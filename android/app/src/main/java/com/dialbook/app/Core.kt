package com.dialbook.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.telephony.TelephonyManager
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/* ------------------------------------------------------------------ */
/* Application: notification channel + background sync schedule       */
/* ------------------------------------------------------------------ */
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CHANNEL, "Call outcomes", NotificationManager.IMPORTANCE_HIGH)
            ch.description = "Asks you to log the outcome after a call with a lead"
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
            val chat = NotificationChannel(CHAT, "Team chat", NotificationManager.IMPORTANCE_HIGH)
            chat.description = "Messages from your colleagues"
            getSystemService(NotificationManager::class.java).createNotificationChannel(chat)
        }
        SyncWorker.schedulePeriodic(this)
    }

    companion object { const val CHANNEL = "calls"; const val CHAT = "team-chat" }
}

/* ------------------------------------------------------------------ */
/* Saved settings                                                      */
/* ------------------------------------------------------------------ */
class Prefs(ctx: Context) {
    private val p: SharedPreferences = ctx.getSharedPreferences("dialbook", Context.MODE_PRIVATE)

    var url: String get() = p.getString("url", "") ?: ""; set(v) = p.edit().putString("url", v).apply()
    var anonKey: String get() = p.getString("key", "") ?: ""; set(v) = p.edit().putString("key", v).apply()
    var access: String get() = p.getString("access", "") ?: ""; set(v) = p.edit().putString("access", v).apply()
    var refresh: String get() = p.getString("refresh", "") ?: ""; set(v) = p.edit().putString("refresh", v).apply()
    var expiresAt: Long get() = p.getLong("exp", 0); set(v) = p.edit().putLong("exp", v).apply()
    var userId: String get() = p.getString("uid", "") ?: ""; set(v) = p.edit().putString("uid", v).apply()
    var email: String get() = p.getString("email", "") ?: ""; set(v) = p.edit().putString("email", v).apply()
    var name: String get() = p.getString("name", "") ?: ""; set(v) = p.edit().putString("name", v).apply()
    var role: String get() = p.getString("role", "") ?: ""; set(v) = p.edit().putString("role", v).apply()
    var lastSync: Long get() = p.getLong("lastSync", 0); set(v) = p.edit().putLong("lastSync", v).apply()
    var lastRun: Long get() = p.getLong("lastRun", 0); set(v) = p.edit().putLong("lastRun", v).apply()
    var lastError: String get() = p.getString("lastError", "") ?: ""; set(v) = p.edit().putString("lastError", v).apply()
    var callsLogged: Int get() = p.getInt("logged", 0); set(v) = p.edit().putInt("logged", v).apply()
    var recordingsUploaded: Int get() = p.getInt("recs", 0); set(v) = p.edit().putInt("recs", v).apply()
    /** When the last recording was sent, and how many answered calls since then had none (is call recording switched off in the phone?). */
    var lastRecording: Long get() = p.getLong("lastRec", 0); set(v) = p.edit().putLong("lastRec", v).apply()
    var callsWithoutRecording: Int get() = p.getInt("noRec", 0); set(v) = p.edit().putInt("noRec", v).apply()
    /** A random name this installation gives itself: one person may use two phones. What the phone last told Dialpro about itself, and from
     *  when on it says the same again, see PhoneReport. */
    val device: String get() = p.getString("device", null) ?: UUID.randomUUID().toString().take(18).also { p.edit().putString("device", it).apply() }
    var reportKey: String get() = p.getString("reportKey", "") ?: ""; set(v) = p.edit().putString("reportKey", v).apply()
    var reportNext: Long get() = p.getLong("reportNext", 0); set(v) = p.edit().putLong("reportNext", v).apply()
    /** A newer version of this app that waits to be installed (0 = none), see Updates. */
    var update: Long get() = p.getLong("update", 0); set(v) = p.edit().putLong("update", v).apply()
    var recordingsEnabled: Boolean get() = p.getBoolean("recOn", true); set(v) = p.edit().putBoolean("recOn", v).apply()
    var extraFolder: String get() = p.getString("folder", "") ?: ""; set(v) = p.edit().putString("folder", v).apply()
    var dispositions: String get() = p.getString("dispos", "") ?: ""; set(v) = p.edit().putString("dispos", v).apply()
    var chatNotified: Long get() = p.getLong("chatNotified", 0); set(v) = p.edit().putLong("chatNotified", v).apply()
    var settingsJson: String get() = p.getString("settings", "{}") ?: "{}"; set(v) = p.edit().putString("settings", v).apply()
    var pendingRecs: String get() = p.getString("pendingRecs", "[]") ?: "[]"; set(v) = p.edit().putString("pendingRecs", v).apply()
    /** Numbers the telecaller marked "Personal call" (last 10 digits). Kept only on this phone. */
    var personal: Set<String> get() = p.getStringSet("personal", emptySet()) ?: emptySet(); set(v) = p.edit().putStringSet("personal", v).apply()
    fun isPersonal(digits: String) = personal.contains(digits.takeLast(10))
    fun addPersonal(digits: String) { personal = personal + digits.takeLast(10) }
    /** Calls with numbers not in the CRM, waiting for "Add as lead" / "Personal call". Kept only on this phone. */
    var unknownCalls: String get() = p.getString("unknownCalls", "[]") ?: "[]"; set(v) = p.edit().putString("unknownCalls", v).apply()
    fun addUnknown(o: JSONObject) {
        val arr = try { JSONArray(unknownCalls) } catch (e: Exception) { JSONArray() }
        for (i in 0 until arr.length()) if (arr.getJSONObject(i).optString("external_id") == o.optString("external_id")) return
        arr.put(o)
        val keep = JSONArray(); val from = maxOf(0, arr.length() - 30)
        for (i in from until arr.length()) keep.put(arr.get(i))
        unknownCalls = keep.toString()
    }
    /** Removes the given call, and every other waiting call with the same number. */
    fun removeUnknown(externalId: String, digits: String) {
        val arr = try { JSONArray(unknownCalls) } catch (e: Exception) { JSONArray() }
        val keep = JSONArray()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (o.optString("external_id") != externalId && Fmt.digits(o.optString("number")).takeLast(10) != digits.takeLast(10)) keep.put(o)
        }
        unknownCalls = keep.toString()
    }

    val connected get() = url.isNotEmpty() && anonKey.isNotEmpty()
    val loggedIn get() = connected && refresh.isNotEmpty() && userId.isNotEmpty()

    fun logout() {
        p.edit().remove("access").remove("refresh").remove("exp").remove("uid").remove("email").remove("name").remove("role").apply()
    }

    /** Connection code from the web CRM: base64 of {"u": url, "k": anonKey}. */
    fun applyCode(code: String): Boolean {
        return try {
            val o = JSONObject(String(Base64.decode(code.trim(), Base64.DEFAULT)))
            val u = o.getString("u").trim().trimEnd('/')
            val k = o.getString("k").trim()
            if (!u.startsWith("https://") || k.length < 20) return false
            url = u; anonKey = k; true
        } catch (e: Exception) { false }
    }
}

/* ------------------------------------------------------------------ */
/* Supabase REST client (auth, database, storage)                      */
/* ------------------------------------------------------------------ */
class ApiError(message: String, val code: Int) : Exception(message)

object Api {
    private val http = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(180, TimeUnit.SECONDS)
        // the version of the app: Supabase shows it at each phone's sign-in
        .addInterceptor { it.proceed(it.request().newBuilder().header("User-Agent", "Dialpro/${BuildConfig.VERSION_NAME} okhttp/4.12.0").build()) }
        .build()
    private val JSON = "application/json; charset=utf-8".toMediaType()

    private fun errorText(body: String, code: Int): String = try {
        val o = JSONObject(body)
        o.optString("msg").ifEmpty { o.optString("message") }.ifEmpty { o.optString("error_description") }
            .ifEmpty { o.optString("error") }.ifEmpty { "Server error $code" }
    } catch (e: Exception) { "Server error $code" }

    private fun saveSession(ctx: Context, o: JSONObject) {
        val p = Prefs(ctx)
        p.access = o.getString("access_token")
        p.refresh = o.getString("refresh_token")
        p.expiresAt = System.currentTimeMillis() + o.optLong("expires_in", 3600) * 1000
        val u = o.optJSONObject("user")
        if (u != null) { p.userId = u.getString("id"); p.email = u.optString("email") }
    }

    /** A caller with several mobile numbers can use the email of any of them (function login_email). Without an answer: the email as typed. */
    private fun loginEmail(p: Prefs, typed: String): String = try {
        val req = Request.Builder().url("${p.url}/rest/v1/rpc/login_email").header("apikey", p.anonKey)
            .header("Authorization", "Bearer ${p.anonKey}")
            .post(JSONObject().put("p_email", typed).toString().toRequestBody(JSON)).build()
        http.newCall(req).execute().use { r ->
            val answer = if (r.isSuccessful) JSONArray("[" + (r.body?.string() ?: "") + "]").optString(0) else ""
            if (answer.contains("@")) answer else typed
        }
    } catch (e: Exception) { typed }

    fun login(ctx: Context, email: String, password: String) {
        val p = Prefs(ctx)
        val body = JSONObject().put("email", loginEmail(p, email)).put("password", password).toString()
        val req = Request.Builder().url("${p.url}/auth/v1/token?grant_type=password")
            .header("apikey", p.anonKey).post(body.toRequestBody(JSON)).build()
        http.newCall(req).execute().use { r ->
            val t = r.body?.string() ?: ""
            if (!r.isSuccessful) throw ApiError(if (r.code == 400) "Wrong email or password." else errorText(t, r.code), r.code)
            saveSession(ctx, JSONObject(t))
        }
    }

    @Synchronized
    private fun refreshToken(ctx: Context) {
        val p = Prefs(ctx)
        if (p.refresh.isEmpty()) throw ApiError("Please sign in again.", 401)
        val body = JSONObject().put("refresh_token", p.refresh).toString()
        val req = Request.Builder().url("${p.url}/auth/v1/token?grant_type=refresh_token")
            .header("apikey", p.anonKey).post(body.toRequestBody(JSON)).build()
        http.newCall(req).execute().use { r ->
            val t = r.body?.string() ?: ""
            if (!r.isSuccessful) {
                // the sign-in has ended (signed out by the admin, or used up): 401 brings every screen back to the sign-in form
                if (r.code == 400 || r.code == 401) { p.logout(); throw ApiError("Please sign in again.", 401) }
                throw ApiError("Please sign in again.", r.code)
            }
            saveSession(ctx, JSONObject(t))
        }
    }

    private fun token(ctx: Context): String {
        val p = Prefs(ctx)
        if (p.access.isEmpty() || System.currentTimeMillis() > p.expiresAt - 60_000) refreshToken(ctx)
        return Prefs(ctx).access
    }

    private fun send(ctx: Context, method: String, path: String, body: String?, extra: Map<String, String> = emptyMap(), retry: Boolean = true): String {
        val p = Prefs(ctx)
        val b = Request.Builder().url(p.url + path)
            .header("apikey", p.anonKey)
            .header("Authorization", "Bearer " + token(ctx))
        extra.forEach { (k, v) -> b.header(k, v) }
        when (method) {
            "GET" -> b.get()
            else -> b.method(method, (body ?: "{}").toRequestBody(JSON))
        }
        http.newCall(b.build()).execute().use { r ->
            val t = r.body?.string() ?: ""
            if (r.code == 401 && retry) { refreshToken(ctx); return send(ctx, method, path, body, extra, false) }
            if (!r.isSuccessful) throw ApiError(errorText(t, r.code), r.code)
            return t
        }
    }

    fun get(ctx: Context, path: String): String = send(ctx, "GET", path, null)
    fun rpc(ctx: Context, fn: String, args: JSONObject): String = send(ctx, "POST", "/rest/v1/rpc/$fn", args.toString())
    fun post(ctx: Context, path: String, body: String): String = send(ctx, "POST", path, body, mapOf("Prefer" to "return=minimal"))

    /** Sends a call recording straight to the owner's Dropbox: the CRM gives a link that works once, the phone sends the file there, then the
     *  CRM looks at it and ties it to the call. Nothing of it goes through the CRM's own storage (small monthly allowance).
     *  ApiError: this way did not work (410 = the call is gone). Any other exception: the CRM cannot be reached, try again later. */
    fun sendRecording(ctx: Context, callId: String, ext: String, bytes: ByteArray) {
        val q = JSONObject().put("call", callId).put("ext", ext).put("hash", dropboxHash(bytes)).put("bytes", bytes.size)
        val t = JSONObject(send(ctx, "POST", "/functions/v1/recordings", q.put("action", "upload").toString()))
        if (t.optBoolean("done")) return   // sent before, only the answer did not come through
        try {
            val req = Request.Builder().url(t.getString("url")).post(bytes.toRequestBody("application/octet-stream".toMediaType())).build()
            // 410 = the link was used already: this very upload, whose answer got lost. The CRM looks whether the recording is really there.
            http.newCall(req).execute().use { r -> if (!r.isSuccessful && r.code != 410) throw ApiError("Dropbox did not take the recording (${r.code})", 0) }
            send(ctx, "POST", "/functions/v1/recordings", q.put("action", "uploaded").put("place", t.getString("place")).toString())
        } catch (e: ApiError) { throw e
        } catch (e: Exception) { throw ApiError("Dropbox could not be reached", 0) }
    }

    /** Dropbox's own checksum of a file: SHA-256 of the SHA-256s of every 4 MB. */
    fun dropboxHash(bytes: ByteArray): String {
        val all = MessageDigest.getInstance("SHA-256")
        for (i in bytes.indices step 4 * 1024 * 1024) {
            val part = MessageDigest.getInstance("SHA-256"); part.update(bytes, i, minOf(4 * 1024 * 1024, bytes.size - i)); all.update(part.digest())
        }
        return all.digest().joinToString("") { String.format(Locale.US, "%02x", it) }
    }

    /** The way through the CRM's storage; every night GitHub moves these to Dropbox. Only when the straight way does not work. */
    fun upload(ctx: Context, objectPath: String, bytes: ByteArray, contentType: String) {
        val p = Prefs(ctx)
        val req = Request.Builder().url("${p.url}/storage/v1/object/recordings/$objectPath")
            .header("apikey", p.anonKey)
            .header("Authorization", "Bearer " + token(ctx))
            .header("x-upsert", "true")
            .post(bytes.toRequestBody(contentType.toMediaType())).build()
        http.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw ApiError(errorText(r.body?.string() ?: "", r.code), r.code)
        }
    }

    private fun objUrl(path: String) = path.split("/").joinToString("/") { android.net.Uri.encode(it) }

    /** Uploads a file to a storage bucket (team chat photos and files: bucket "team-files"). */
    fun uploadTo(ctx: Context, bucket: String, objectPath: String, bytes: ByteArray, contentType: String) {
        val p = Prefs(ctx)
        val req = Request.Builder().url("${p.url}/storage/v1/object/$bucket/${objUrl(objectPath)}")
            .header("apikey", p.anonKey)
            .header("Authorization", "Bearer " + token(ctx))
            .post(bytes.toRequestBody(contentType.toMediaType())).build()
        http.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw ApiError(errorText(r.body?.string() ?: "", r.code), r.code)
        }
    }

    /** A link to a private file that works for [seconds]. */
    fun signedUrl(ctx: Context, bucket: String, objectPath: String, seconds: Int = 3600): String {
        val t = send(ctx, "POST", "/storage/v1/object/sign/$bucket/${objUrl(objectPath)}", JSONObject().put("expiresIn", seconds).toString())
        val rel = JSONObject(t).optString("signedURL").ifEmpty { JSONObject(t).optString("signedUrl") }
        if (rel.isEmpty()) throw ApiError("This file is no longer available.", 404)
        return Prefs(ctx).url + "/storage/v1" + (if (rel.startsWith("/")) rel else "/$rel")
    }

    /** Loads the signed-in person's profile; returns null when not approved yet. */
    fun profile(ctx: Context): JSONObject? {
        val p = Prefs(ctx)
        val arr = JSONArray(get(ctx, "/rest/v1/profiles?select=*&id=eq.${p.userId}"))
        if (arr.length() == 0) return null
        val o = arr.getJSONObject(0)
        p.name = o.optString("name"); p.role = o.optString("role")
        return if (o.optBoolean("active")) o else null
    }

    /** Two questions at the same time: the screen waits for the slower answer, not for both in turn. */
    fun <A, B> both(a: () -> A, b: () -> B): Pair<A, B> = runBlocking(Dispatchers.IO) { val y = async { b() }; a() to y.await() }

    fun loadDispositions(ctx: Context): JSONArray {
        val p = Prefs(ctx)
        loadSettings(ctx)
        return try { JSONArray(p.dispositions) } catch (e: Exception) { JSONArray() }
    }

    /** The CRM's settings (outcomes, lost reasons, call scripts, company name); the last copy is kept for offline use.
     *  They hardly ever change: asked again after five minutes, or with the Refresh button. */
    fun loadSettings(ctx: Context): JSONObject {
        val p = Prefs(ctx)
        try {
            val arr = JSONArray(Kept.get(ctx, "settings", 5 * 60_000L, true) { settingsNow(ctx) })
            if (arr.length() > 0) {
                val data = arr.getJSONObject(0).getJSONObject("data")
                data.optJSONArray("dispositions")?.let { p.dispositions = it.toString() }
                p.settingsJson = data.toString()
            }
        } catch (e: Exception) { /* use cached copy */ }
        return try { JSONObject(p.settingsJson) } catch (e: Exception) { JSONObject() }
    }

    /** The call scripts are nearly all of the settings' size, and the free server plan counts every download: they are fetched only when
     *  their version is a new one (supabase/settings-lite.sql). Otherwise the copy on this phone is used, which carries its version. */
    private fun settingsNow(ctx: Context): String {
        val lite = try { get(ctx, "/rest/v1/settings?select=data:settings_lite,v:scripts_ver&id=eq.1") }
            catch (e: ApiError) { if (e.code != 400) throw e; return get(ctx, "/rest/v1/settings?select=data&id=eq.1") }   // database not updated yet
        val row = JSONArray(lite).optJSONObject(0) ?: return "[]"
        val data = row.getJSONObject("data")
        val v = if (row.isNull("v")) "" else row.optString("v")
        if (v.isNotEmpty()) {
            val own = try { JSONObject(Prefs(ctx).settingsJson) } catch (e: Exception) { JSONObject() }
            val scripts = own.optJSONArray("scripts")
            if (scripts != null && own.optString("scripts_v") == v) data.put("scripts", scripts).put("scripts_v", v)
            else {
                val s = JSONArray(get(ctx, "/rest/v1/settings?select=s:data-%3Escripts,v:scripts_ver&id=eq.1")).getJSONObject(0)
                data.put("scripts", s.optJSONArray("s") ?: JSONArray()).put("scripts_v", s.optString("v"))
            }
        }
        return JSONArray().put(JSONObject().put("data", data)).toString()
    }
}

/* ------------------------------------------------------------------ */
/* Answers kept for a moment                                           */
/* ------------------------------------------------------------------ */
/** The CRM's last answers, only in the phone's memory. A screen that opens again shows them at once and asks the CRM again only when
 *  they are older than a few seconds or something was saved since. The same question is never on its way twice: a second tap gets the
 *  answer (or the problem) of the first one. */
object Kept {
    private class Answer(val asked: Long, val came: Long, val body: String)
    private class Problem(val asked: Long, val came: Long, val e: Exception)
    private val answers = ConcurrentHashMap<String, Answer>()
    private val problems = ConcurrentHashMap<String, Problem>()
    private val locks = ConcurrentHashMap<String, Any>()
    private val times = ConcurrentHashMap<String, Long>()
    @Volatile private var savedAt = 0L

    private fun now() = SystemClock.elapsedRealtime()
    private fun key(ctx: Context, name: String) = Prefs(ctx).userId + " " + name

    /** Something was saved (an outcome, a call, a new lead): all lists are asked again. */
    fun changed() { savedAt = now() }

    /** The answer to [load], at most [maxAgeMs] old. fixed = saving an outcome does not change it (settings, programs, colleagues). */
    fun get(ctx: Context, name: String, maxAgeMs: Long, fixed: Boolean = false, load: () -> String): String {
        val k = key(ctx, name); val t = now()
        synchronized(locks.getOrPut(k) { Any() }) {
            val a = answers[k]
            if (a != null && (fixed || a.asked > savedAt) && (a.came > t || t - a.asked < maxAgeMs)) return a.body
            val p = problems[k]
            if (p != null && p.came > t && (fixed || p.asked > savedAt)) throw p.e   // the one we waited for did not get through
            val asked = now()
            val body = try {
                load().also { if (it.trimStart().startsWith("<")) throw ApiError("No answer from the CRM. Check your internet.", 0) }   // a web page (a hotel's or operator's sign-in page)
            } catch (e: Exception) { problems[k] = Problem(asked, now(), e); throw e }
            if (answers.size > 60) answers.clear()
            answers[k] = Answer(asked, now(), body)
            return body
        }
    }

    /** The last answer, to show while a new one is on its way: only when nothing was saved since, and at most ten minutes old. */
    fun last(ctx: Context, name: String): String? =
        answers[key(ctx, name)]?.takeIf { it.asked > savedAt && now() - it.asked < 10 * 60_000L }?.body

    /** For the small checks of the home screen: true when the last one is at least [ms] ago. */
    fun due(ctx: Context, name: String, ms: Long): Boolean {
        val k = key(ctx, name); val t = now(); val before = times[k]
        if (before != null && t - before < ms) return false
        times[k] = t
        return true
    }
    fun dueAgain(ctx: Context, name: String) { times.remove(key(ctx, name)) }
    fun forget(ctx: Context, name: String) { answers.remove(key(ctx, name)) }
    fun clear() { savedAt = now(); answers.clear(); problems.clear(); times.clear() }
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
object Fmt {
    private val isoFmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    fun iso(ms: Long): String = synchronized(isoFmt) { isoFmt.format(Date(ms)) }
    fun parse(s: String?): Long {
        if (s.isNullOrEmpty() || s == "null") return 0
        return try {
            val clean = s.replace(Regex("(\\.\\d{3})\\d*"), "$1").replace(Regex("\\+00:00$"), "Z")
            val f = if (clean.contains('.')) "yyyy-MM-dd'T'HH:mm:ss.SSSXXX" else "yyyy-MM-dd'T'HH:mm:ssXXX"
            SimpleDateFormat(f, Locale.US).parse(clean)?.time ?: 0
        } catch (e: Exception) { 0 }
    }
    fun when_(ms: Long): String = if (ms == 0L) "" else SimpleDateFormat("d MMM, h:mm a", Locale("en", "IN")).format(Date(ms))
    fun dur(sec: Long): String = if (sec >= 60) "${sec / 60}m ${sec % 60}s" else "${sec}s"
    fun digits(s: String): String = s.filter { it.isDigit() }
    fun e164(s: String): String {
        val d = s.filter { it.isDigit() || it == '+' }
        if (d.startsWith("+")) return d
        val n = d.trimStart('0')
        return if (n.length == 10) "+91$n" else if (n.length == 12 && n.startsWith("91")) "+$n" else n
    }
}

fun Context.has(perm: String) = ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED

/* ------------------------------------------------------------------ */
/* Phone state: when a call ends, sync the call history                */
/* ------------------------------------------------------------------ */
class CallReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.getStringExtra(TelephonyManager.EXTRA_STATE) == TelephonyManager.EXTRA_STATE_IDLE) {
            // Check the call history right away (background jobs can be delayed for a long time on
            // Samsung and others, which hid the question after incoming calls). Uploads wait for the job.
            val app = ctx.applicationContext
            val done = goAsync()
            Thread {
                try {
                    Thread.sleep(3000)   // give the phone time to write the call into its history
                    val p = Prefs(app)
                    if (p.loggedIn && app.has(android.Manifest.permission.READ_CALL_LOG)) CallSync.run(app, uploads = false)
                } catch (e: Exception) {
                } finally { done.finish() }
            }.start()
            SyncWorker.runSoon(ctx, 20)
        }
    }
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */
object Notify {
    fun askOutcome(ctx: Context, callId: String, leadName: String, leadId: String, seconds: Long, direction: String) {
        if (Build.VERSION.SDK_INT >= 33 && !ctx.has(android.Manifest.permission.POST_NOTIFICATIONS)) return
        val i = Intent(ctx, OutcomeActivity::class.java)
            .putExtra("call_id", callId).putExtra("lead_name", leadName).putExtra("lead_id", leadId)
            .putExtra("seconds", seconds).putExtra("direction", direction)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(ctx, callId.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val what = if (seconds > 0) "Talked ${Fmt.dur(seconds)}" else "Not connected"
        val n = NotificationCompat.Builder(ctx, App.CHANNEL)
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("Log the outcome: $leadName")
            .setContentText("$what. Tap to pick the outcome and set a follow-up.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try { NotificationManagerCompat.from(ctx).notify(callId.hashCode(), n) } catch (e: SecurityException) { }
    }

    fun cancel(ctx: Context, callId: String) = NotificationManagerCompat.from(ctx).cancel(callId.hashCode())

    /** After a call with a number that is not a lead: ask "Add as lead" or "Personal call". Nothing is saved until they choose. */
    fun askUnknown(ctx: Context, number: String, direction: String, start: Long, seconds: Long, externalId: String) {
        Prefs(ctx).addUnknown(JSONObject().put("number", number).put("direction", direction).put("start", start)
            .put("seconds", seconds).put("external_id", externalId))
        if (Build.VERSION.SDK_INT >= 33 && !ctx.has(android.Manifest.permission.POST_NOTIFICATIONS)) return
        val i = Intent(ctx, UnknownCallActivity::class.java)
            .putExtra("number", number).putExtra("direction", direction).putExtra("start", start)
            .putExtra("seconds", seconds).putExtra("external_id", externalId)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pi = PendingIntent.getActivity(ctx, externalId.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val what = when { direction == "missed" -> "Missed call"; seconds > 0 -> "Talked ${Fmt.dur(seconds)}"; else -> "Not connected" }
        val n = NotificationCompat.Builder(ctx, App.CHANNEL)
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("New number: $number")
            .setContentText("$what. Not in the CRM. Tap: add as lead, or mark as personal.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try { NotificationManagerCompat.from(ctx).notify(externalId.hashCode(), n) } catch (e: SecurityException) { }
    }

    fun cancelUnknown(ctx: Context, externalId: String) = NotificationManagerCompat.from(ctx).cancel(externalId.hashCode())
}

object Work {
    val netOnly: Constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
}

fun scheduleNow(ctx: Context, delaySec: Long) {
    val req = OneTimeWorkRequestBuilder<SyncWorker>().setInitialDelay(delaySec, TimeUnit.SECONDS).setConstraints(Work.netOnly).build()
    WorkManager.getInstance(ctx).enqueueUniqueWork("sync-now", ExistingWorkPolicy.APPEND_OR_REPLACE, req)
}

fun scheduleRetry(ctx: Context) {
    val req = OneTimeWorkRequestBuilder<SyncWorker>().setInitialDelay(90, TimeUnit.SECONDS).setConstraints(Work.netOnly).build()
    WorkManager.getInstance(ctx).enqueueUniqueWork("sync-retry", ExistingWorkPolicy.KEEP, req)
}

fun schedulePeriodicSync(ctx: Context) {
    val req = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(Work.netOnly).build()
    WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("sync-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
}
