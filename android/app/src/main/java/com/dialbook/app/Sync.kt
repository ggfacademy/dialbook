package com.dialbook.app

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.CallLog
import android.provider.MediaStore
import android.telecom.TelecomManager
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Background job: reads new entries from the phone's call history and logs calls with leads. */
class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val p = Prefs(applicationContext)
        if (!p.loggedIn) return@withContext Result.success()
        try { TeamChat.notifyNew(applicationContext) } catch (e: Exception) { Log.w("Dialbook", "chat check failed", e) }
        if (!applicationContext.has(Manifest.permission.READ_CALL_LOG)) { PhoneReport.send(applicationContext); return@withContext Result.success() }
        try {
            CallSync.run(applicationContext)
            p.lastError = ""
            PhoneReport.send(applicationContext)
            Result.success()
        } catch (e: Exception) {
            Log.w("Dialbook", "sync failed", e)
            p.lastError = e.message ?: "Sync failed"
            if (runAttemptCount < 3) Result.retry() else Result.success()
        }
    }

    companion object {
        fun runSoon(ctx: Context, delaySec: Long = 0) = scheduleNow(ctx, delaySec)
        fun schedulePeriodic(ctx: Context) = schedulePeriodicSync(ctx)
    }
}

object CallSync {
    private data class Row(val number: String, val type: Int, val date: Long, val duration: Long)

    /** uploads = false: only log calls (used right after a call ends); recordings are queued for the background job. */
    fun run(ctx: Context, uploads: Boolean = true) {
        logNew(ctx)
        if (uploads) Recordings.retryPending(ctx)   // outside the lock: a long upload must not hold up the question after the next call
        Prefs(ctx).lastRun = System.currentTimeMillis()
    }

    @Synchronized
    private fun logNew(ctx: Context) {
        val p = Prefs(ctx)
        // First run: only look back 2 hours so personal history is never uploaded in bulk.
        val since = if (p.lastSync == 0L) System.currentTimeMillis() - 2 * 3600_000L else p.lastSync
        val rows = mutableListOf<Row>()
        val proj = arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION)
        ctx.contentResolver.query(
            CallLog.Calls.CONTENT_URI, proj, "${CallLog.Calls.DATE} > ?", arrayOf(since.toString()),
            "${CallLog.Calls.DATE} ASC"
        )?.use { c ->
            while (c.moveToNext()) rows.add(Row(c.getString(0) ?: "", c.getInt(1), c.getLong(2), c.getLong(3)))
        }

        for (r in rows) {
            val direction = when (r.type) {
                CallLog.Calls.OUTGOING_TYPE -> "outgoing"
                CallLog.Calls.INCOMING_TYPE -> "incoming"
                CallLog.Calls.MISSED_TYPE -> "missed"
                CallLog.Calls.REJECTED_TYPE -> "rejected"
                CallLog.Calls.BLOCKED_TYPE -> "blocked"
                else -> "other"
            }
            val digits = Fmt.digits(r.number)
            if (digits.length >= 6 && direction != "blocked" && !p.isPersonal(digits)) {
                val externalId = "${p.userId}:${r.date}:${digits.takeLast(10)}"
                val args = JSONObject()
                    .put("p_phone", r.number)
                    .put("p_direction", direction)
                    .put("p_started_at", Fmt.iso(r.date))
                    .put("p_duration", r.duration)
                    .put("p_external_id", externalId)
                val res = try { Api.rpc(ctx, "log_phone_call", args).trim() } catch (e: ApiError) {
                    // one call that the CRM refuses must not hold up all later ones. Sign-in, approval and network problems still stop here and try again.
                    val why = e.message ?: ""
                    if (e.code != 400 || why.contains("not approved") || why.startsWith("Server error")) throw e
                    Log.w("Dialbook", "call refused, skipped", e)
                    p.lastSync = r.date
                    continue
                }
                if (res.isEmpty() || res == "null") {
                    // Not a lead: nothing is saved. Ask the telecaller whether it was a new enquiry.
                    if (direction == "incoming" || direction == "outgoing" || direction == "missed") {
                        Notify.askUnknown(ctx, r.number, direction, r.date, r.duration, externalId)
                    }
                } else {
                    val o = JSONObject(res)
                    if (!o.optBoolean("duplicate")) {
                        val callId = o.getString("call_id")
                        p.callsLogged = p.callsLogged + 1
                        Kept.changed()
                        if (r.duration > 0 && p.recordingsEnabled) Recordings.addPending(ctx, callId, r.date, r.duration, digits)
                        if (direction == "outgoing" || direction == "incoming") {
                            Notify.askOutcome(ctx, callId, o.optString("lead_name"), o.optString("lead_id"), r.duration, direction)
                        }
                    }
                }
            }
            p.lastSync = r.date
        }
    }
}

/**
 * Finds the call recording that the phone's own dialer saved (Samsung, Xiaomi, OnePlus, Oppo,
 * Realme, Vivo and others) and uploads it. Only files in call-recording folders, or whose name
 * contains the caller's number, are ever uploaded.
 */
object Recordings {
    private val FOLDERS = listOf(
        "Recordings/Call", "Recordings/Call Recordings", "Call", "Call Recordings", "CallRecordings",
        "MIUI/sound_recorder/call_rec", "Music/Recordings/Call Recordings", "Record/Call", "Record/PhoneRecord",
        "Recordings/PhoneRecord", "PhoneRecord", "Sounds/CallRecord", "Recorder/call", "Recordings/Sound records/Call"
    )

    private data class Candidate(val uri: Uri?, val file: File?, val name: String, val mime: String, val modified: Long)

    /** "All files access". (Some test setups and odd phones throw here instead of answering; treat that as "no".) */
    fun allFiles() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && (try { Environment.isExternalStorageManager() } catch (e: Exception) { false })

    fun canRead(ctx: Context): Boolean {
        if (allFiles()) return true
        return if (Build.VERSION.SDK_INT >= 33) ctx.has(Manifest.permission.READ_MEDIA_AUDIO)
        else ctx.has(Manifest.permission.READ_EXTERNAL_STORAGE)
    }

    private fun looksLikeCallRecording(path: String, name: String, digits: String): Boolean {
        val low = path.lowercase()
        val last = digits.takeLast(10)
        return low.contains("call") || low.contains("phonerecord") || (last.length >= 6 && Fmt.digits(name).contains(last))
    }

    private fun score(c: Candidate, callEnd: Long, digits: String): Long {
        var s = -Math.abs(c.modified - callEnd) / 1000
        if (digits.length >= 6 && Fmt.digits(c.name).contains(digits.takeLast(10))) s += 100_000
        return s
    }

    private fun find(ctx: Context, start: Long, durationSec: Long, digits: String): Candidate? {
        val end = start + durationSec * 1000
        val lo = start - 60_000
        val hi = end + 10 * 60_000
        val found = mutableListOf<Candidate>()
        val extra = Prefs(ctx).extraFolder.trim().trim('/').lowercase()

        // 1) Media index (works with the normal "Music and audio" permission)
        try {
            val uri = MediaStore.Files.getContentUri("external")
            val proj = arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.MIME_TYPE, MediaStore.MediaColumns.DATA, MediaStore.MediaColumns.SIZE)
            val sel = "${MediaStore.MediaColumns.MIME_TYPE} LIKE 'audio/%' AND ${MediaStore.MediaColumns.DATE_MODIFIED} BETWEEN ? AND ?"
            ctx.contentResolver.query(uri, proj, sel, arrayOf((lo / 1000).toString(), (hi / 1000).toString()), null)?.use { c ->
                while (c.moveToNext()) {
                    val id = c.getLong(0)
                    val name = c.getString(1) ?: ""
                    val path = c.getString(4) ?: ""
                    val size = c.getLong(5)
                    if (size < 2_000) continue
                    if (!looksLikeCallRecording(path, name, digits) && !(extra.isNotEmpty() && path.lowercase().contains(extra))) continue
                    found.add(Candidate(ContentUris.withAppendedId(uri, id), null, name, c.getString(3) ?: "audio/mpeg", c.getLong(2) * 1000))
                }
            }
        } catch (e: Exception) { Log.w("Dialbook", "media query failed", e) }

        // 2) Direct folder scan (needs "All files access", used when the media index misses a folder)
        if (found.isEmpty() && allFiles()) {
            val root = Environment.getExternalStorageDirectory()
            val folders = FOLDERS + listOfNotNull(Prefs(ctx).extraFolder.trim().trim('/').ifEmpty { null })
            for (f in folders) {
                val dir = File(root, f)
                dir.listFiles()?.forEach { file ->
                    val m = file.lastModified()
                    if (file.isFile && m in lo..hi && file.length() > 2_000) {
                        val ext = file.extension.lowercase()
                        if (ext in listOf("m4a", "mp3", "amr", "aac", "wav", "3gp", "ogg", "opus", "awb")) {
                            found.add(Candidate(null, file, file.name, mimeFor(ext), m))
                        }
                    }
                }
            }
        }
        return found.maxByOrNull { score(it, end, digits) }
    }

    /** When this phone itself last saved a call recording, as far as Dialbook can see (null = no recording on it). */
    fun newest(ctx: Context): Long? {
        if (!canRead(ctx)) return null
        val extra = Prefs(ctx).extraFolder.trim().trim('/').lowercase()
        var last = 0L
        try {
            val proj = arrayOf(MediaStore.MediaColumns.DATA, MediaStore.MediaColumns.DATE_MODIFIED)
            ctx.contentResolver.query(MediaStore.Files.getContentUri("external"), proj, "${MediaStore.MediaColumns.MIME_TYPE} LIKE 'audio/%'", null,
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC")?.use { c ->
                while (last == 0L && c.moveToNext()) {
                    val folder = (c.getString(0) ?: "").substringBeforeLast('/', "").lowercase()   // the folder only: a ringtone may be called "Missed call"
                    if (folder.contains("call") || folder.contains("phonerecord") || (extra.isNotEmpty() && folder.contains(extra))) last = c.getLong(1) * 1000
                }
            }
        } catch (e: Exception) { Log.w("Dialbook", "media query failed", e) }
        if (last == 0L && allFiles()) {
            val root = Environment.getExternalStorageDirectory()
            last = (FOLDERS + listOfNotNull(Prefs(ctx).extraFolder.trim().trim('/').ifEmpty { null }))
                .maxOf { f -> File(root, f).listFiles()?.filter { it.isFile }?.maxOfOrNull { it.lastModified() } ?: 0L }
        }
        return last.takeIf { it > 0 }
    }

    private fun mimeFor(ext: String) = when (ext) {
        "mp3" -> "audio/mpeg"; "amr" -> "audio/amr"; "wav" -> "audio/wav"; "3gp" -> "audio/3gpp"
        "ogg", "opus" -> "audio/ogg"; "aac" -> "audio/aac"; "awb" -> "audio/amr-wb"; else -> "audio/mp4"
    }

    private fun extFor(c: Candidate): String {
        val e = c.name.substringAfterLast('.', "").lowercase()
        return if (e.isNotEmpty() && e.length <= 4) e else "m4a"
    }

    /** Returns true when the recording was sent (or there is nothing to wait for), false when the phone has not saved one (yet).
     *  An exception: there is one, but it did not get through. */
    fun tryUpload(ctx: Context, callId: String, start: Long, durationSec: Long, digits: String): Boolean {
        val p = Prefs(ctx)
        val c = find(ctx, start, durationSec, digits) ?: return false
        if (System.currentTimeMillis() - c.modified < 5_000) return false   // the phone may still be writing it
        val bytes = try {
            if (c.uri != null) ctx.contentResolver.openInputStream(c.uri)?.use { it.readBytes() } else c.file?.readBytes()
        } catch (e: Exception) { null } ?: return false
        if (bytes.size > 50 * 1024 * 1024) return true
        try { Api.sendRecording(ctx, callId, extFor(c), bytes) } catch (e: ApiError) {
            if (e.code == 410) return true   // the call was deleted
            Log.w("Dialbook", "not straight to Dropbox, through the CRM instead", e)
            val path = "${p.userId}/$callId.${extFor(c)}"
            Api.upload(ctx, path, bytes, c.mime.ifEmpty { "audio/mp4" })
            Api.rpc(ctx, "attach_recording", JSONObject().put("p_call", callId).put("p_path", path))
        }
        p.recordingsUploaded = p.recordingsUploaded + 1; p.lastRecording = System.currentTimeMillis(); p.callsWithoutRecording = 0
        return true
    }

    private val pendingLock = Any()
    private fun pending(ctx: Context) = try { JSONArray(Prefs(ctx).pendingRecs) } catch (e: Exception) { JSONArray() }

    fun addPending(ctx: Context, callId: String, start: Long, durationSec: Long, digits: String) {
        synchronized(pendingLock) {
            val p = Prefs(ctx)
            p.pendingRecs = pending(ctx).put(JSONObject().put("id", callId).put("start", start).put("dur", durationSec).put("d", digits)
                .put("added", System.currentTimeMillis()).put("u", p.userId)).toString()
        }
        scheduleRetry(ctx)
    }

    /** Sends the recordings that wait. Some phones save the recording a little after the call ends: they are looked for during 30 minutes.
     *  One that is there but does not get through (no internet) is tried again for three days. While Dialbook may not open the recordings,
     *  the calls wait as long too: allowed on Monday, those of Saturday still arrive.
     *  One at a time: two background jobs must not send the same recording. */
    @Synchronized
    fun retryPending(ctx: Context) {
        val p = Prefs(ctx)
        val arr = pending(ctx)
        val gone = mutableSetOf<String>()
        val wait = notAllowed(ctx)
        if (wait && p.callsWithoutRecording > 0) p.callsWithoutRecording = 0   // nobody could look: that says nothing about the phone
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val age = System.currentTimeMillis() - o.optLong("added")
            var done = age > 3 * 24 * 3600_000L
            if (!done && !wait && o.optString("u", p.userId) == p.userId) done = try {   // the phone changed hands: that person's calls wait for their next sign-in
                val sent = tryUpload(ctx, o.getString("id"), o.getLong("start"), o.getLong("dur"), o.optString("d"))
                if (!sent && age > 30 * 60_000) p.callsWithoutRecording = p.callsWithoutRecording + 1
                sent || age > 30 * 60_000
            } catch (e: Exception) { Log.w("Dialbook", "recording waits", e); false }
            if (done) gone.add(o.optString("id"))
        }
        // read again: a call may have been added while the others were uploaded
        synchronized(pendingLock) {
            val now = pending(ctx); val keep = JSONArray()
            for (i in 0 until now.length()) now.getJSONObject(i).let { if (it.optString("id") !in gone) keep.put(it) }
            Prefs(ctx).pendingRecs = keep.toString()
        }
    }

    /** The phone's own call recording seems to be switched off: several answered calls in a row and no recording. "Saving recordings: Off" on
     *  the Status tab ends the reminder (some phones cannot record, or keep recordings where no other app gets them). */
    fun missing(ctx: Context): Boolean = Prefs(ctx).let { it.recordingsEnabled && it.callsWithoutRecording >= 5 }

    /** The recordings are wanted, but Dialbook may not open them. (With Google's Phone app allowing it would not help.) */
    fun notAllowed(ctx: Context): Boolean = Prefs(ctx).recordingsEnabled && !canRead(ctx) && !PhoneReport.googleDialer(ctx)

    fun pendingCount(ctx: Context): Int = try { JSONArray(Prefs(ctx).pendingRecs).length() } catch (e: Exception) { 0 }
}

/**
 * Tells Dialpro which phone this is and whether its call recordings can be saved, for the Team page of managers and admins: model, Android,
 * version of the app, the Phone app that makes the calls, when the last recording was sent and when the phone itself last saved one.
 * No names, no numbers, no file names. Sent after the check for new calls when something changed, otherwise twice a day
 * (function phone_report, supabase/phone-status.sql). It never holds anything up: when it does not work, it is tried again an hour later.
 */
object PhoneReport {
    private const val AGAIN = 12 * 3600_000L

    /** The Phone app that makes this phone's calls. Google's keeps its recordings where no other app can read them. */
    fun dialer(ctx: Context): String = try { ctx.getSystemService(TelecomManager::class.java)?.defaultDialerPackage ?: "" } catch (e: Exception) { "" }
    fun googleDialer(ctx: Context) = dialer(ctx) == "com.google.android.dialer"

    private fun model(): String {
        val maker = (Build.MANUFACTURER ?: "").replaceFirstChar { it.uppercase() }; val model = Build.MODEL ?: ""
        return if (model.startsWith(maker, true)) model else "$maker $model"
    }

    @Synchronized
    fun send(ctx: Context) {
        try {
            val p = Prefs(ctx); val now = System.currentTimeMillis()
            val o = JSONObject().put("device", p.device).put("model", model()).put("android", Build.VERSION.RELEASE ?: "").put("version", BuildConfig.VERSION_CODE)
                .put("tree", BuildConfig.APP_TREE).put("dialer", dialer(ctx)).put("sees_calls", ctx.has(Manifest.permission.READ_CALL_LOG))
                .put("can_read", Recordings.canRead(ctx)).put("saving", p.recordingsEnabled)
            // what changes with every call is not in here; "none found for five calls" and "one came again today" are
            val key = "${p.userId} $o ${Recordings.missing(ctx)} ${p.lastRecording / (24 * 3600_000L)}"
            if (p.reportNext - now in 1..AGAIN && (p.reportKey == key || p.reportKey.isEmpty())) return   // empty: it did not work the last time
            o.put("missing", p.callsWithoutRecording).put("waiting", Recordings.pendingCount(ctx))
            if (p.lastRecording > 0) o.put("last_sent", p.lastRecording)
            Recordings.newest(ctx)?.let { o.put("newest", it) }
            try {
                Api.rpc(ctx, "phone_report", JSONObject().put("p", o))
                p.reportKey = key; p.reportNext = now + AGAIN
            } catch (e: Exception) { p.reportKey = ""; p.reportNext = now + 3600_000L; throw e }
        } catch (e: Exception) { Log.w("Dialbook", "phone report not sent", e) }
    }
}
