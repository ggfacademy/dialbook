package com.dialbook.app

import android.Manifest
import android.app.Activity
import android.app.Application
import android.content.ContentProvider
import android.content.ContentUris
import android.content.ContentValues
import android.content.Intent
import android.database.MatrixCursor
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.telecom.TelecomManager
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import androidx.work.ListenableWorker
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowAlertDialog
import org.robolectric.shadows.ShadowSystemClock
import java.io.File
import java.io.FileOutputStream
import java.time.Duration
import java.util.concurrent.TimeUnit
import org.robolectric.util.ReflectionHelpers

class PreviewApp : Application() {
    override fun onCreate() { super.onCreate(); WorkManagerTestInitHelper.initializeTestWorkManager(this) }
}

/** The phone's list of sound files, with the recordings that the test puts there: name, folder, when it was saved. */
class FakeMedia : ContentProvider() {
    class Rec(val id: Long, val path: String, val modified: Long, val data: ByteArray)
    companion object { val files = mutableListOf<Rec>() }
    override fun onCreate() = true
    override fun query(uri: Uri, projection: Array<String>?, selection: String?, args: Array<String>?, order: String?) =
        MatrixCursor(projection!!).apply {
            val span = args?.map { it.toLong() } ?: listOf(0L, Long.MAX_VALUE)
            files.filter { it.modified / 1000 in span[0]..span[1] }.sortedByDescending { it.modified }.forEach { f ->
                addRow(projection.map { c -> when (c) { MediaStore.MediaColumns._ID -> f.id; MediaStore.MediaColumns.DISPLAY_NAME -> f.path.substringAfterLast('/')
                    MediaStore.MediaColumns.DATE_MODIFIED -> f.modified / 1000; MediaStore.MediaColumns.MIME_TYPE -> "audio/mp4"
                    MediaStore.MediaColumns.DATA -> f.path; else -> f.data.size.toLong() } })
            }
        }
    override fun getType(uri: Uri) = "audio/mp4"
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, args: Array<String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<String>?) = 0
}

/** Renders the main screens with sample data as PNG files in build/previews, so the design can be checked without a phone. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], application = PreviewApp::class, qualifiers = "w393dp-h852dp-xxhdpi")
class PreviewTest {
    private val server = MockWebServer()
    private val out = File(System.getProperty("user.dir") ?: ".", "build/previews").apply { mkdirs() }
    private val now = System.currentTimeMillis()
    private fun at(h: Double) = Fmt.iso(now + (h * 3_600_000).toLong())

    private val leads = """[
      {"id":"l1","name":"Karthik Raja","phone":"+91 97890 44556","city":"Tambaram","stage":"interested","priority":"hot","call_count":2,"next_follow_up_at":"${at(-2.0)}","language":"Tamil","campaign_id":"c1","screen_dates":"yes","screen_fee":"discuss","note":"Wants the weekend batch. Will confirm after talking to family."},
      {"id":"l2","name":"Madhavan R","phone":"+91 98401 23456","city":"Chennai","stage":"new","priority":"","call_count":0,"next_follow_up_at":null},
      {"id":"l3","name":"Lakshmi Narayanan","phone":"+91 99620 77889","city":"Chennai","stage":"followup","priority":"warm","call_count":1,"next_follow_up_at":"${at(3.0)}"},
      {"id":"l4","name":"Sravani K","phone":"+91 98100 12345","city":"Vijayawada","stage":"contacted","priority":"","call_count":1,"next_follow_up_at":"${at(26.0)}"},
      {"id":"l5","name":"Deepa S","phone":"+91 98405 15675","city":"Chennai","stage":"new","priority":"hot","call_count":0,"next_follow_up_at":null}]"""
    private val dispos = """[{"id":"interested","name":"Interested","connected":true,"stage":"interested","fu":true},{"id":"callback","name":"Call back later","connected":true,"stage":"followup","fu":true},
      {"id":"info_shared","name":"Details shared","connected":true,"stage":"contacted","fu":true},{"id":"converted","name":"Converted / Sale","connected":true,"stage":"won","fu":false},
      {"id":"not_interested","name":"Not interested","connected":true,"stage":"lost","fu":false},{"id":"no_answer","name":"Did not pick","connected":false,"stage":"","fu":true},
      {"id":"busy","name":"Busy / Cut the call","connected":false,"stage":"","fu":true},{"id":"unreachable","name":"Switched off","connected":false,"stage":"","fu":true},
      {"id":"old_converted","name":"Old converted","connected":true,"stage":"","fu":false,"tag":"Old converted"}]"""

    /** Everything the app asked the CRM for; [failOnce] fails one time, every answer takes [slow] ms, [many] = a caller with 120 open leads. */
    private val asked = java.util.Collections.synchronizedList(mutableListOf<String>())
    @Volatile private var failOnce = ""
    @Volatile private var slow = 0L
    @Volatile private var many = false
    /** The call scripts come on their own, with this version ("" = with the settings, "old" = the database does not know versions yet). */
    @Volatile private var scriptsV = ""
    private val sent = java.util.concurrent.ConcurrentHashMap<String, String>()
    /** What the website says about the newest app, and how the way to Dropbox answers ("" = well). */
    @Volatile private var newest = ""
    @Volatile private var dropbox = ""
    private class Got(val path: String, val headers: okhttp3.Headers, val body: ByteArray)
    private val got = java.util.Collections.synchronizedList(mutableListOf<Got>())
    private fun count(part: String) = synchronized(asked) { asked.count { it.contains(part) } }

    @Before fun setUp() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path ?: ""
                asked.add(path)
                if (path.contains("/rpc/")) sent[path.substringAfter("/rpc/")] = request.body.clone().readUtf8()
                if (path.contains("version.json")) return if (newest.isEmpty()) MockResponse().setResponseCode(404) else MockResponse().setBody(newest)
                if (path.contains("/functions/") || path.contains("/apitul/") || path.contains("/storage/") || path.contains("attach_recording")) {
                    got.add(Got(path, request.headers, request.body.clone().readByteArray())); return recordings(path, request.body.clone().readUtf8())
                }
                if (scriptsV == "old" && path.contains("settings_lite")) return MockResponse().setResponseCode(400).setBody("""{"message":"column settings.settings_lite does not exist"}""")
                if (failOnce.isNotEmpty() && path.contains(failOnce)) {
                    failOnce = ""
                    return MockResponse().setResponseCode(500).setBody("""{"message":"Please try again"}""").setHeadersDelay(slow, TimeUnit.MILLISECONDS)
                }
                val body = when {
                    path.startsWith("/rest/v1/profiles") -> """[{"id":"u1","name":"Priya Dharshini","active":true,"role":"telecaller","languages":["Tamil"]},
                        {"id":"u2","name":"Sathish Damodaran","active":true,"role":"admin"},{"id":"u3","name":"Kavya Reddy","active":true,"role":"telecaller"},{"id":"u4","name":"Arun Prakash","active":true,"role":"manager"}]"""
                    path.startsWith("/rest/v1/rpc/team_unread") -> "3"
                    path.startsWith("/rest/v1/rpc/team_inbox") -> """[{"channel":"team","last_at":"${at(-0.7)}","last_body":"Good morning team! Call every new Facebook lead within 15 minutes.","last_sender":"u2","unread":2},
                        {"channel":"dm:u1:u2","last_at":"${at(-0.3)}","last_body":"Priya, please send the payment QR to Karthik today.","last_sender":"u2","unread":1}]"""
                    path.startsWith("/rest/v1/team_messages") -> """[{"id":"m4","channel":"team","sender_id":"u1","body":"Will call him at 4 pm","created_at":"${at(-0.2)}"},
                        {"id":"m3","channel":"team","sender_id":"u3","body":"This lead wants the Hyderabad batch, I speak Telugu, I will take it.","created_at":"${at(-0.5)}","lead":{"id":"l4","name":"Sravani K","phone":"+91 98100 12345"}},
                        {"id":"m2","channel":"team","sender_id":"u3","body":"Noted sir 👍","created_at":"${at(-2.9)}"},
                        {"id":"m1","channel":"team","sender_id":"u2","body":"Good morning team! Today's focus: call every new Facebook lead within 15 minutes. Target 60 calls each.","created_at":"${at(-3.0)}"}]"""
                    path.startsWith("/rest/v1/rpc/newspaper_names") -> """["Dinamalar","The Hindu","Eenadu"]"""
                    path.startsWith("/rest/v1/rpc/today_progress") -> """[{"agent":"u1","name":"Priya","calls":37,"connected":15,"converted":1,"talk":1800,"due":4,"target":{"calls":60,"connected":20,"converted":1}}]"""
                    path.startsWith("/rest/v1/rpc/calls_to_log") -> """[{"id":"k1","started_at":"${at(-0.3)}","duration":184,"direction":"outgoing","lead_id":"l1","lead_name":"Karthik Raja","lead_phone":"+91 97890 44556"},
                        {"id":"k2","started_at":"${at(-1.2)}","duration":0,"direction":"outgoing","lead_id":"l2","lead_name":"Madhavan R","lead_phone":"+91 98401 23456"}]"""
                    path.contains("settings_lite") && scriptsV.isNotEmpty() -> """[{"data":{"company":"Global Gold Foundation","stages":[{"id":"new","name":"New"},{"id":"followup","name":"Follow-up"},{"id":"negotiation","name":"Payment pending"}],"dispositions":$dispos},"v":"$scriptsV"}]"""
                    path.contains("s:data-") -> """[{"s":[{"name":"GAC Tamil","language":"Tamil","body":"Script $scriptsV"}],"v":"$scriptsV"}]"""
                    path.startsWith("/rest/v1/settings") -> """[{"data":{"company":"Global Gold Foundation","stages":[{"id":"new","name":"New"},{"id":"followup","name":"Follow-up"},{"id":"negotiation","name":"Payment pending"}],"dispositions":$dispos,
                        "scripts":[{"name":"GAC Tamil","language":"Tamil","body":"Vanakkam {first_name}, I am {agent} from {company}..."}]}}]"""
                    path.startsWith("/rest/v1/leads") && path.contains("id=eq.l2") -> "[" + "{" + leads.substringAfter("{\"id\":\"l2\"").substringBefore("},").let { "\"id\":\"l2\"$it" } + "}]"
                    path.startsWith("/rest/v1/leads") && path.contains("id=eq.") -> "[" + leads.substringAfter("[").substringBefore("},") + "}]"
                    path.startsWith("/rest/v1/leads") && path.contains("next_follow_up_at=lt") -> leads.replace(Regex(""",\s*\{"id":"l[245]"[^}]*\}"""), "")
                    path.startsWith("/rest/v1/leads") && many -> (1..120).joinToString(",", "[", "]") { """{"id":"m$it","name":"Lead number $it","phone":"+91 90000 00${100 + it}","city":"Chennai","stage":"new","priority":"","call_count":0,"next_follow_up_at":null}""" }
                    path.startsWith("/rest/v1/leads") -> leads
                    path.startsWith("/rest/v1/calls") -> """[{"id":"k9","outcome":"callback","started_at":"${at(-24.0)}","duration":245,"source":"phone","note":"Asked for weekend timings","recording_path":"x"}]"""
                    path.startsWith("/rest/v1/campaigns") && path.contains("active=eq.true") -> """[{"id":"c1","name":"Gold Appraisal Training - Chennai"},{"id":"c2","name":"Gold Appraisal Training - Hyderabad"},
                        {"id":"c3","name":"Gold Appraisal Training - Vijayawada"},{"id":"c4","name":"Gold Audit and Appraisal – Mumbai"},{"id":"c5","name":"Gold Audit and Appraisal – Mysuru"}]"""
                    path.startsWith("/rest/v1/campaigns") -> """[{"name":"Gold Appraisal – Chennai","script":""}]"""
                    else -> "[]"
                }
                return MockResponse().setHeader("Content-Type", "application/json").setBody(body).setHeadersDelay(slow, TimeUnit.MILLISECONDS)
            }
        }
        server.start()
        Kept.clear(); pass(100)
        val app = ApplicationProvider.getApplicationContext<Application>()
        shadowOf(app).grantPermissions(Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_PHONE_STATE, Manifest.permission.CALL_PHONE,
            Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.READ_MEDIA_AUDIO)
        val p = Prefs(app)
        p.url = server.url("/").toString().trimEnd('/'); p.anonKey = "anon-key-for-preview-only-000000"
        p.access = "token"; p.refresh = "refresh"; p.expiresAt = now + 3_600_000; p.userId = "u1"; p.name = "Priya Dharshini"
        p.unknownCalls = """[{"number":"+91 90031 22334","direction":"incoming","start":${now - 1_800_000},"seconds":95,"external_id":"x1"}]"""
        app.getSharedPreferences("dialbook", 0).edit().putBoolean("permsDone", true).apply()
    }

    @After fun tearDown() { Updates.site = WEB_URL; Updates.reset(); FakeMedia.files.clear(); server.shutdown() }

    /** Stands in for the CRM's function "recordings", Dropbox and the CRM's own storage. */
    private fun recordings(path: String, body: String): MockResponse {
        fun bad(code: Int, why: String) = MockResponse().setResponseCode(code).setBody("""{"error":"$why"}""")
        return when {
            path.contains("/apitul/") -> when (dropbox) { "full" -> MockResponse().setResponseCode(409).setBody("conflict"); "cut" -> MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)
                "used" -> MockResponse().setResponseCode(410).setBody("Temporary upload link has been recently consumed.")
                else -> MockResponse().setBody("""{"content-hash":"x"}""") }
            path.contains("/storage/") || path.contains("attach_recording") -> if (dropbox == "offline") MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START) else MockResponse().setBody("{}")
            dropbox == "offline" -> MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START)
            dropbox == "none" -> MockResponse().setResponseCode(404).setBody("""{"code":"NOT_FOUND","message":"Requested function was not found"}""")
            dropbox == "key" -> bad(400, "Dropbox did not accept Dialpro's key."); dropbox == "gone" -> bad(410, "This call was not found.")
            body.contains("\"uploaded\"") -> if (dropbox == "lost") bad(400, "The recording did not arrive in Dropbox.") else MockResponse().setBody("""{"ok":true}""")
            dropbox == "done" -> MockResponse().setBody("""{"done":true}""")
            else -> MockResponse().setBody("""{"url":"${server.url("/apitul/1/once")}","place":"/CRM/recordings/2026-12/2026-12-30 13.05 Karthik 1.m4a"}""")
        }
    }

    private fun settle() { repeat(30) { Thread.sleep(60); shadowOf(Looper.getMainLooper()).idle() } }

    private fun shot(a: Activity, name: String) {
        settle()
        val v = a.window.decorView
        val w = 1179; val h = 2556
        v.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
        v.layout(0, 0, w, h)
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(bmp))
        FileOutputStream(File(out, "$name.png")).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun clickText(root: View, label: String): Boolean {
        if (root is TextView && root.text.toString() == label) {
            var x: View? = root
            while (x != null && !x.hasOnClickListeners()) x = x.parent as? View
            x?.performClick(); return x != null
        }
        if (root is ViewGroup) for (i in 0 until root.childCount) if (clickText(root.getChildAt(i), label)) return true
        return false
    }

    @Test fun screens() {
        val main = Robolectric.buildActivity(MainActivity::class.java).setup().get()
        shot(main, "1-my-leads")
        clickText(main.window.decorView, "Follow-ups"); shot(main, "2-follow-ups")
        clickText(main.window.decorView, "To log"); shot(main, "3-to-log")
        clickText(main.window.decorView, "Chat"); shot(main, "7-chat")
        clickText(main.window.decorView, "Status"); settle(); shot(main, "9-status")
        val app = ApplicationProvider.getApplicationContext<Application>()
        val lead = Robolectric.buildActivity(LeadActivity::class.java, Intent(app, LeadActivity::class.java).putExtra("lead_id", "l1")).setup().get()
        shot(lead, "4-lead")
        val oc = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k1").putExtra("lead_name", "Karthik Raja").putExtra("lead_id", "l1").putExtra("seconds", 184L)).setup().get()
        settle(); clickText(oc.window.decorView, "●  Interested"); shot(oc, "5-call-outcome")
        val oc2 = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k2").putExtra("lead_name", "Madhavan R").putExtra("lead_id", "l2").putExtra("seconds", 95L)).setup().get()
        settle(); clickText(oc2.window.decorView, "Gold Appraisal Training - Hyderabad"); shot(oc2, "5b-call-outcome-no-program")
        val un = Robolectric.buildActivity(UnknownCallActivity::class.java, Intent(app, UnknownCallActivity::class.java)
            .putExtra("number", "+91 90031 22334").putExtra("external_id", "x1").putExtra("direction", "incoming").putExtra("start", now - 1_800_000).putExtra("seconds", 95L)).setup().get()
        shot(un, "6-new-number")
        settle(); clickText(un.window.decorView, "Newspaper ad"); shot(un, "6b-new-number-newspaper")
        val oc3 = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k2").putExtra("lead_name", "New caller 2334").putExtra("lead_id", "l2").putExtra("seconds", 95L).putExtra("program_asked", true)).setup().get()
        settle(); clickText(oc3.window.decorView, "●  Interested"); settle(); shot(oc3, "5c-call-outcome-interested-needs-program")
        val chat = Robolectric.buildActivity(ChatActivity::class.java, Intent(app, ChatActivity::class.java).putExtra("channel", "team").putExtra("title", "Everyone")).setup().get()
        shot(chat, "8-chat-thread")
    }

    /** Lets time pass, on the phone's own clock too. */
    private fun pass(ms: Long) { repeat((ms / 50).toInt()) { Thread.sleep(50); shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(50)) } }

    private fun find(root: View, label: String): TextView? {
        if (root is TextView && root.text.toString() == label) return root
        if (root is ViewGroup) for (i in 0 until root.childCount) find(root.getChildAt(i), label)?.let { return it }
        return null
    }

    /** Ten taps on "Save outcome" save once. When it did not work, the button is back and works again. */
    @Test fun savesOnlyOnce() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val oc = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k1").putExtra("lead_name", "Karthik Raja").putExtra("lead_id", "l1").putExtra("seconds", 184L)).setup().get()
        pass(1_500); clickText(oc.window.decorView, "●  Call back later")
        val save = find(oc.window.decorView, "Save outcome")!!
        slow = 600; failOnce = "set_call_outcome"
        repeat(10) { save.performClick() }
        assertEquals("Saving…", save.text.toString())
        pass(1_500)
        assertEquals("one request for ten taps", 1, count("rpc/set_call_outcome"))
        assertEquals("the button is back after a failure", "Save outcome", save.text.toString())
        assertFalse(oc.isFinishing)
        repeat(10) { save.performClick() }
        pass(1_500)
        assertEquals(2, count("rpc/set_call_outcome"))
        assertTrue("saved, screen closed", oc.isFinishing)
    }

    /** The outcomes are there at once, the lead's questions a moment later: an Interested lead is not saved without them. */
    @Test fun waitsForTheQuestions() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        Prefs(app).dispositions = dispos; slow = 1_500
        val oc = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k2").putExtra("lead_name", "Madhavan R").putExtra("lead_id", "l2").putExtra("seconds", 60L)).setup().get()
        pass(300)
        val v = oc.window.decorView
        assertTrue("the outcomes are there at once", clickText(v, "●  Interested"))
        val save = find(v, "Save outcome")!!
        save.performClick(); pass(200)
        assertEquals("the questions are still loading", 0, count("rpc/set_call_outcome"))
        slow = 0; pass(4_500)
        save.performClick(); pass(300)
        assertEquals("no program picked yet", 0, count("rpc/set_call_outcome"))
        assertTrue(clickText(v, "Gold Appraisal Training - Hyderabad"))
        save.performClick(); pass(1_000)
        assertEquals(1, count("rpc/set_call_outcome")); assertEquals(1, count("rpc/set_lead_program"))
        assertTrue(oc.isFinishing)
    }

    /** Another outcome tapped while the first one is being saved is not lost: the screen stays and saves again. */
    @Test fun changedWhileSaving() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val oc = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k1").putExtra("lead_name", "Karthik Raja").putExtra("lead_id", "l1").putExtra("seconds", 184L)).setup().get()
        pass(1_500)
        val v = oc.window.decorView
        clickText(v, "●  Did not pick"); val save = find(v, "Save outcome")!!
        slow = 800; save.performClick(); pass(100)
        clickText(v, "●  Call back later"); pass(1_500)
        assertEquals(1, count("rpc/set_call_outcome")); assertFalse("the screen stays", oc.isFinishing)
        assertEquals("Save outcome", save.text.toString())
        save.performClick(); pass(1_500)
        assertEquals(2, count("rpc/set_call_outcome")); assertTrue(oc.isFinishing)
    }

    /** Old converted: no question which program they want, no follow-up, one request. Another outcome brings the question back. */
    @Test fun oldConverted() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val oc = Robolectric.buildActivity(OutcomeActivity::class.java, Intent(app, OutcomeActivity::class.java)
            .putExtra("call_id", "k2").putExtra("lead_name", "Madhavan R").putExtra("lead_id", "l2").putExtra("seconds", 60L)).setup().get()
        pass(1_500)
        val v = oc.window.decorView
        val program = find(v, "Gold Appraisal Training - Hyderabad")!!
        assertTrue("the question is there", program.isShown)
        assertTrue(clickText(v, "Gold Appraisal Training - Hyderabad"))
        assertTrue(clickText(v, "●  Old converted")); assertFalse("the question is gone", program.isShown)
        clickText(v, "Tomorrow 11 AM"); shot(oc, "5d-call-outcome-old-converted")
        clickText(v, "●  Call back later"); assertTrue("the question is back", program.isShown)
        clickText(v, "●  Old converted")
        find(v, "Save outcome")!!.performClick(); pass(1_000)
        assertEquals(1, count("rpc/set_call_outcome")); assertEquals("no program is set", 0, count("rpc/set_lead_program"))
        val o = org.json.JSONObject(sent["set_call_outcome"]!!)
        assertEquals("old_converted", o.getString("p_outcome")); assertTrue("no follow-up", o.isNull("p_follow_up"))
        assertTrue(oc.isFinishing)
    }

    @Test fun statusNames() {
        val s = org.json.JSONObject("""{"stages":[{"id":"negotiation","name":"Payment pending"},{"id":"won","name":"Converted"}]}""")
        fun name(l: String, st: org.json.JSONObject = s) = stageName(org.json.JSONObject(l), st)
        assertEquals("Payment pending", name("""{"stage":"negotiation","tags":["Old converted"]}"""))
        assertEquals("Converted", name("""{"stage":"won","tags":["VIP"]}"""))
        assertEquals("Old converted", name("""{"stage":"won","tags":["VIP","Old converted"]}"""))
        assertEquals("Won", name("""{"stage":"won","tags":null}""", org.json.JSONObject()))
        assertEquals("Follow up", name("""{"stage":"follow_up"}"""))
    }

    /** The lists use the CRM's names too, also on a new phone, which has no settings before its first list. */
    @Test fun statusNamesInLists() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        assertEquals("a new phone", "{}", Prefs(app).settingsJson)
        val home = Robolectric.buildActivity(MainActivity::class.java).setup(); pass(1_500)
        fun has(t: String) = find(home.get().window.decorView, t) != null
        assertTrue("Leads", has("Follow-up")); assertFalse(has("Followup"))
        assertEquals("the settings came once", 1, count("/rest/v1/settings"))
        clickText(home.get().window.decorView, "Follow-ups"); pass(1_500)
        assertTrue("Follow-ups", has("Follow-up")); assertFalse(has("Followup"))
        assertEquals("and are not asked for again", 1, count("/rest/v1/settings"))
    }

    /** The call scripts are downloaded once, and again only when their version is a new one. */
    @Test fun scriptsOnlyWhenNew() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        fun load(v: String): org.json.JSONObject {
            scriptsV = v; Kept.clear(); var r = org.json.JSONObject()
            Thread { r = Api.loadSettings(app) }.apply { start(); join() }
            return r
        }
        fun body(s: org.json.JSONObject) = s.getJSONArray("scripts").getJSONObject(0).getString("body")
        assertEquals("Script a", body(load("a"))); assertEquals(1, count("s:data-"))
        repeat(3) { assertEquals("Script a", body(load("a"))) }
        assertEquals("same version: not downloaded again", 1, count("s:data-"))
        assertEquals("Script b", body(load("b"))); assertEquals("new version", 2, count("s:data-"))
        assertEquals("the outcomes are kept as before", 9, org.json.JSONArray(Prefs(app).dispositions).length())
        failOnce = "s:data-"
        assertEquals("no answer: the last copy", "Script b", body(load("c")))
        assertEquals("next time it is fetched", "Script c", body(load("c")))
        assertTrue("database without versions: everything at once", body(load("old")).startsWith("Vanakkam"))
        assertEquals(1, count("settings?select=data&"))
    }

    /** The home screen opened again and again asks nothing twice; after something was saved it asks for the list again. */
    @Test fun homeAsksOnce() {
        many = true
        val home = Robolectric.buildActivity(MainActivity::class.java).setup()
        pass(1_500)
        val parts = listOf("/rest/v1/leads", "rpc/today_progress", "rpc/team_unread", "/rest/v1/profiles?select=*")
        assertEquals("each question once", listOf(1, 1, 1, 1), parts.map { count(it) })
        repeat(5) { home.pause().resume(); pass(300) }
        assertEquals("opened again: nothing new to ask", listOf(1, 1, 1, 1), parts.map { count(it) })
        val v = home.get().window.decorView
        assertEquals("all 120 cards are there", 120, (1..120).count { find(v, "Lead number $it") != null })
        clickText(v, "New"); pass(1_000)
        assertEquals("another filter is another question", 2, count("/rest/v1/leads"))
        Kept.changed(); pass(100)
        home.pause().resume(); pass(1_000)
        assertEquals("asked again after saving", 3, count("/rest/v1/leads"))
        assertEquals(2, count("rpc/today_progress"))
        assertEquals(120, (1..120).count { find(home.get().window.decorView, "Lead number $it") != null })
    }

    /** The chat looks for new messages every 4 seconds, but never while the last answer is still on its way. */
    @Test fun chatWaitsForTheAnswer() {
        slow = 5_000
        val app = ApplicationProvider.getApplicationContext<Application>()
        Robolectric.buildActivity(ChatActivity::class.java, Intent(app, ChatActivity::class.java).putExtra("channel", "team").putExtra("title", "Everyone")).setup()
        pass(12_000)
        assertTrue("asked ${count("/rest/v1/team_messages")} times", count("/rest/v1/team_messages") in 1..3)
    }

    /* ---------------- updates ---------------- */
    /** The app stays open for days: it looks again after three hours, and the bar stays until the new version is installed. */
    @Test fun updateReachesTheHomeScreen() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val v = Updates.mine(app); fun site(code: Long, tree: String?) { newest = if (tree == null) """{"code": $code}""" else """{"code": $code, "app": "$tree"}""" }
        Updates.site = server.url("/").toString(); Updates.reset(); site(v, "other")
        val home = Robolectric.buildActivity(MainActivity::class.java).setup(); val a = home.get()
        fun bar() = find(a.window.decorView, "New version of the app is ready") != null
        fun again() { home.pause().resume(); pass(500) }
        pass(1_000)
        assertEquals("asked when it starts", 1, count("version.json")); assertFalse("this is the newest one", bar())
        site(v + 1, "other"); again()
        assertEquals("not at every opening", 1, count("version.json")); assertFalse(bar())
        ShadowSystemClock.advanceBy(Duration.ofHours(3)); again()
        assertEquals("again after three hours", 2, count("version.json")); assertTrue("the bar is there without a restart", bar())
        val q = ShadowAlertDialog.getLatestAlertDialog(); assertTrue(q.isShowing); q.getButton(android.content.DialogInterface.BUTTON_NEGATIVE).performClick(); pass(200)
        assertTrue("Later: the bar stays", bar()); shot(a, "10-update-ready")
        clickText(a.window.decorView, "Follow-ups"); pass(300); assertTrue("on every tab", bar())
        ShadowSystemClock.advanceBy(Duration.ofHours(4)); again()
        assertEquals(3, count("version.json")); assertTrue("the question comes once per version", ShadowAlertDialog.getLatestAlertDialog() === q)
        newest = ""; ShadowSystemClock.advanceBy(Duration.ofHours(4)); again()
        assertEquals(4, count("version.json")); assertTrue("no answer from the website: the bar stays", bar())
        ShadowSystemClock.advanceBy(Duration.ofMinutes(6)); site(v + 2, "newer"); again()
        assertEquals("no answer: again after five minutes", 5, count("version.json"))
        assertTrue("a newer version: a new question", ShadowAlertDialog.getLatestAlertDialog() !== q); assertTrue(bar())
        // a phone with the version that waits (it was installed): no bar
        Prefs(app).update = v; home.pause().resume(); pass(300); assertFalse("installed", bar())
        if (BuildConfig.APP_TREE.isEmpty()) return
        site(v + 9, BuildConfig.APP_TREE); ShadowSystemClock.advanceBy(Duration.ofHours(4)); again()
        assertFalse("only the website changed: nothing to install", bar())
        site(v + 9, null); ShadowSystemClock.advanceBy(Duration.ofHours(4)); again()
        assertTrue("a website without fingerprints: by the number", bar())
    }

    /* ---------------- recordings ---------------- */
    private val call = "7d3b8c5e-1111-4222-8333-944455566677"
    private fun rec(size: Int, minutesAgo: Double = 2.0, path: String = "/storage/emulated/0/Recordings/Call/Call recording Karthik_261230_130512.m4a"): ByteArray {
        val app = ApplicationProvider.getApplicationContext<Application>()
        if (FakeMedia.files.isEmpty()) Robolectric.buildContentProvider(FakeMedia::class.java).create("media")
        val data = ByteArray(size) { (it * 31 + it / 7).toByte() }; val id = 40L + FakeMedia.files.size
        FakeMedia.files.add(FakeMedia.Rec(id, path, System.currentTimeMillis() - (minutesAgo * 60_000).toLong(), data))
        shadowOf(app.contentResolver).registerInputStreamSupplier(ContentUris.withAppendedId(MediaStore.Files.getContentUri("external"), id)) { data.inputStream() }
        return data
    }
    private fun waits(minutesAgo: Double = 1.0, user: String? = "u1", id: String = call) {
        val o = org.json.JSONObject().put("id", id).put("start", System.currentTimeMillis() - 4 * 60_000).put("dur", 120).put("d", "919789044556").put("added", System.currentTimeMillis() - (minutesAgo * 60_000).toLong())
        if (user != null) o.put("u", user)
        val p = Prefs(ApplicationProvider.getApplicationContext()); p.pendingRecs = org.json.JSONArray(p.pendingRecs).put(o).toString()
    }
    private fun send() { val app = ApplicationProvider.getApplicationContext<Application>(); got.clear(); Thread { Recordings.retryPending(app) }.apply { start(); join() } }
    private fun left() = Recordings.pendingCount(ApplicationProvider.getApplicationContext())
    private fun paths() = got.map { it.path.substringAfter("/v1/").substringBefore("/once") }
    private fun hash(b: ByteArray): String { fun s(x: ByteArray) = java.security.MessageDigest.getInstance("SHA-256").digest(x)
        return s(b.toList().chunked(4 * 1024 * 1024).fold(ByteArray(0)) { a, c -> a + s(c.toByteArray()) }).joinToString("") { "%02x".format(it) } }

    /** The recording goes from the phone to Dropbox; only two short questions go to the CRM. */
    @Test fun recordingStraightToDropbox() {
        val p = Prefs(ApplicationProvider.getApplicationContext()); p.callsWithoutRecording = 4
        val data = rec(4 * 1024 * 1024 + 12_345); waits(); send()
        assertEquals(listOf("recordings", "/apitul/1", "recordings"), paths().map { if (it.contains("apitul")) "/apitul/1" else it })
        val ask = org.json.JSONObject(got[0].body.decodeToString()); val there = org.json.JSONObject(got[2].body.decodeToString())
        assertEquals("upload", ask.getString("action")); assertEquals(call, ask.getString("call")); assertEquals("m4a", ask.getString("ext")); assertEquals(data.size, ask.getInt("bytes"))
        assertEquals("Dropbox's checksum, over blocks of 4 MB", hash(data), ask.getString("hash"))
        assertTrue("byte for byte", data.contentEquals(got[1].body)); assertEquals("application/octet-stream", got[1].headers["Content-Type"])
        assertTrue("no key of the CRM goes to Dropbox", got[1].headers["Authorization"] == null && got[1].headers["apikey"] == null)
        assertEquals("uploaded", there.getString("action")); assertTrue(there.getString("place").startsWith("/CRM/recordings/")); assertEquals(ask.getString("hash"), there.getString("hash"))
        assertTrue("the version is in every request", got[0].headers["User-Agent"]!!.startsWith("Dialpro/1.") && got[0].headers["User-Agent"]!!.contains("okhttp"))
        assertEquals(0, left()); assertEquals(1, p.recordingsUploaded); assertEquals(0, p.callsWithoutRecording); assertTrue(p.lastRecording > 0)
        send(); assertEquals("sent once", 0, got.size)
    }

    /** When Dropbox cannot be used, the recording goes through the CRM as before, at once. */
    @Test fun recordingFallsBack() {
        rec(9_000)
        for (why in listOf("full", "cut", "key", "lost", "none")) {
            dropbox = why; waits(); send()
            assertEquals("$why: the old way", listOf("object/recordings/u1/$call.m4a", "rpc/attach_recording"), paths().takeLast(2)); assertEquals(why, 0, left())
            assertEquals("audio/mp4", got[got.size - 2].headers["Content-Type"])
        }
        assertEquals(5, Prefs(ApplicationProvider.getApplicationContext()).recordingsUploaded)
        dropbox = "used"; waits(); send(); assertEquals("the answer got lost: the CRM looks", listOf("recordings", "/apitul/1", "recordings"), paths()); assertEquals(0, left())
        dropbox = "done"; waits(); send(); assertEquals("there already", listOf("recordings"), paths()); assertEquals(0, left())
        dropbox = "gone"; waits(); send(); assertEquals("the call was deleted: nothing is sent", listOf("recordings"), paths()); assertEquals(0, left())
    }

    /** No internet: the recording waits up to three days, not 30 minutes. No recording: looked for during 30 minutes. */
    @Test fun recordingWaits() {
        val p = Prefs(ApplicationProvider.getApplicationContext())
        dropbox = "offline"; rec(9_000); waits(1.0); waits(200.0, id = "b"); waits(3 * 24 * 60 + 1.0, id = "c"); waits(5.0, "u9", "d"); send()
        assertEquals("waiting; only the one of four days ago is given up", 3, left()); assertEquals(0, p.callsWithoutRecording)
        dropbox = ""; send(); assertEquals("internet is back: both are sent", 2, paths().count { it.contains("apitul") }); assertEquals("a colleague's recording waits for the colleague", 1, left())
        p.userId = "u9"; send(); assertEquals(0, left()); p.userId = "u1"
        FakeMedia.files.clear(); waits(1.0); send(); assertEquals("not saved by the phone yet", 1, left()); assertEquals(0, got.size)
        p.pendingRecs = "[]"; waits(31.0, null); send(); assertEquals("never came", 0, left()); assertEquals(1, p.callsWithoutRecording)
        rec(9_000, 0.02); waits(); send(); assertEquals("the phone is still writing it", 0, got.size); assertEquals(1, left())
    }

    /** Five answered calls without a recording: the home screen says so, and How? shows what to do. */
    @Test fun notRecordingHint() {
        val app = ApplicationProvider.getApplicationContext<Application>(); val p = Prefs(app); p.callsWithoutRecording = 4
        val home = Robolectric.buildActivity(MainActivity::class.java).setup(); val a = home.get(); pass(1_000)
        fun bar() = find(a.window.decorView, "Your calls are not being recorded") != null
        assertFalse(bar()); p.callsWithoutRecording = 6; home.pause().resume(); pass(500); assertTrue(bar()); shot(a, "11-not-recording")
        assertTrue(clickText(a.window.decorView, "How?")); pass(500); assertFalse(bar()); shot(a, "12-status-not-recording")
        clickText(a.window.decorView, "Saving recordings: On"); pass(300); clickText(a.window.decorView, "My leads"); pass(500); assertFalse("switched off: no reminder", bar())
    }

    /** What opened since the last look: "asked" is Android's own question, everything else a page of the phone's settings. */
    private fun opened(a: Activity): List<String> = generateSequence { shadowOf(a).nextStartedActivity }
        .map { if (it.action.orEmpty().endsWith("REQUEST_PERMISSIONS")) "asked" else "${it.action} ${it.dataString}" }.toList()

    /** The answer to Android's question, and whether Android would ask another time. */
    private fun answer(a: Activity, code: Int, perms: Array<String>, yes: Boolean, askAgain: Boolean) {
        val app = ApplicationProvider.getApplicationContext<Application>()
        if (yes) shadowOf(app).grantPermissions(*perms)
        perms.forEach { shadowOf(app.packageManager).setShouldShowRequestPermissionRationale(it, askAgain) }
        ReflectionHelpers.setField(Activity::class.java, a, "mHasCurrentPermissionsRequest", false)
        a.onRequestPermissionsResult(code, perms, IntArray(perms.size) { if (yes) 0 else -1 }); pass(300)
    }

    /** Dialbook may not open the recordings: the home screen says so at once, and one tap asks for it. Android asks only twice; then its own switch opens. */
    @Test fun recordingsNotAllowed() {
        val app = ApplicationProvider.getApplicationContext<Application>(); val p = Prefs(app); val audio = arrayOf(Manifest.permission.READ_MEDIA_AUDIO)
        dialer("com.android.contacts"); shadowOf(app).denyPermissions(*audio)
        val home = Robolectric.buildActivity(MainActivity::class.java).setup(); val a = home.get(); pass(1_000)
        fun says(t: String) = find(a.window.decorView, t) != null
        fun bar() = says("Your call recordings are not saved")
        fun tap(t: String) = clickText(a.window.decorView, t)
        assertTrue("before any call", bar()); assertTrue(says("Tap Allow, then Allow again.")); assertFalse(says("Your calls are not being recorded")); shot(a, "15-not-allowed"); assertEquals(listOf<String>(), opened(a))
        assertTrue(tap("Allow")); assertEquals(listOf("asked"), opened(a)); shadowOf(a).lastRequestedPermission.let { assertEquals(3, it.requestCode); assertEquals(audio.toList(), it.requestedPermissions.toList()) }
        answer(a, 3, audio, false, true); assertTrue("refused once: the box stays", bar()); assertEquals("and nothing else opens", listOf<String>(), opened(a))
        tap("Allow"); assertEquals(listOf("asked"), opened(a)); answer(a, 3, audio, false, false); assertTrue(bar()); assertEquals("refused again: nothing opens by itself", listOf<String>(), opened(a))
        tap("Allow"); opened(a); answer(a, 3, audio, false, false)
        assertEquals("Android does not ask any more: its switch opens", listOf("${Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION} package:${app.packageName}"), opened(a))
        p.callsWithoutRecording = 6; home.pause().resume(); pass(300); assertTrue("one box, the one that helps", bar() && !says("Your calls are not being recorded"))
        tap("Status"); pass(400); assertFalse(bar()); assertTrue(says("Dialbook may not open this phone's recordings yet.")); shot(a, "16-status-not-allowed")
        assertTrue("the Status page has the button too", tap("Allow")); assertEquals(listOf("asked"), opened(a))
        answer(a, 3, audio, true, false); assertEquals(listOf<String>(), opened(a)); assertFalse(says("Dialbook may not open this phone's recordings yet.")); assertTrue("now the calls themselves", says("No recording was found for your last 6 answered calls."))
        assertTrue("a hidden folder", tap("Allow all files")); assertEquals(listOf("${Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION} package:${app.packageName}"), opened(a)); shot(a, "18-status-all-files")
        p.callsWithoutRecording = 0; home.pause().resume(); pass(300); assertFalse("nothing is missing: no such button", says("Allow all files")); p.callsWithoutRecording = 6
        tap("My leads"); pass(400); assertFalse(bar()); assertTrue(says("Your calls are not being recorded") && says("Switch it on in your Phone app."))
        shadowOf(app).denyPermissions(*audio); home.pause().resume(); pass(300); assertTrue(bar())
        p.recordingsEnabled = false; home.pause().resume(); pass(300); assertFalse("switched off: no reminder", bar()); p.recordingsEnabled = true
        dialer("com.google.android.dialer"); home.pause().resume(); pass(300); assertFalse("allowing would not help with Google's Phone app", bar()); assertTrue(says("Please tell your admin."))
    }

    /** The same on the page "Allow access": a button that Android no longer answers opens the phone's settings. */
    @Test fun allowButtonsAlwaysDoSomething() {
        val app = ApplicationProvider.getApplicationContext<Application>(); val calls = arrayOf(Manifest.permission.READ_CALL_LOG, Manifest.permission.READ_PHONE_STATE, Manifest.permission.CALL_PHONE)
        shadowOf(app).denyPermissions(Manifest.permission.READ_CALL_LOG)
        val a = Robolectric.buildActivity(MainActivity::class.java).setup().get(); pass(500)
        assertTrue(find(a.window.decorView, "Allow access") != null); shot(a, "17-allow-access")
        assertTrue(clickText(a.window.decorView, "Allow")); assertEquals(listOf("asked"), opened(a)); shadowOf(a).lastRequestedPermission.let { assertEquals(1, it.requestCode); assertEquals(calls.toList(), it.requestedPermissions.toList()) }
        clickText(a.window.decorView, "Allow"); assertEquals("a second tap before the answer", listOf<String>(), opened(a))
        answer(a, 1, calls, false, false); assertEquals(listOf("${Settings.ACTION_APPLICATION_DETAILS_SETTINGS} package:${app.packageName}"), opened(a))
        clickText(a.window.decorView, "Allow"); opened(a); answer(a, 1, calls, true, false)
        assertEquals(listOf<String>(), opened(a)); assertTrue("allowed: on to the leads", find(a.window.decorView, "My leads") != null)
    }

    /** Calls made while Dialbook may not open the recordings wait for three days: allowed on Monday, those of Saturday still arrive. */
    @Test fun recordingsWaitForThePermission() {
        val app = ApplicationProvider.getApplicationContext<Application>(); val p = Prefs(app); val audio = Manifest.permission.READ_MEDIA_AUDIO
        shadowOf(app).denyPermissions(audio); rec(9_000); waits(1.0); waits(40.0, id = "b"); waits(3 * 24 * 60 + 1.0, id = "c")
        repeat(3) { send() }; assertEquals("only the one of four days ago is given up", 2, left()); assertEquals(0, got.size); assertEquals("none is counted as not recorded", 0, p.callsWithoutRecording)
        shadowOf(app).grantPermissions(audio); send(); assertEquals("both are sent", 2, paths().count { it.contains("apitul") }); assertEquals(0, left())
        shadowOf(app).denyPermissions(audio); FakeMedia.files.clear(); repeat(6) { waits(60.0, null, id = "n$it") }; send(); assertEquals(6, left()); assertFalse(Recordings.missing(app))
        shadowOf(app).grantPermissions(audio); send(); assertEquals(0, left()); assertTrue("allowed, and the phone had recorded none: said at once", Recordings.missing(app))
        p.callsWithoutRecording = 0; dialer("com.google.android.dialer"); shadowOf(app).denyPermissions(audio); repeat(5) { waits(60.0, null, id = "g$it") }; send()
        assertEquals("Google's Phone app: nothing to wait for", 0, left()); assertEquals(5, p.callsWithoutRecording)
    }

    /** The background job, as the phone runs it every 15 minutes and after each call. */
    private fun work(): ListenableWorker.Result? {
        var r: ListenableWorker.Result? = null
        val w = TestListenableWorkerBuilder<SyncWorker>(ApplicationProvider.getApplicationContext<Application>()).build()
        Thread { r = kotlinx.coroutines.runBlocking { w.doWork() } }.apply { start(); join() }
        return r
    }
    private fun dialer(name: String) = shadowOf(ApplicationProvider.getApplicationContext<Application>().getSystemService(TelecomManager::class.java)).setDefaultDialerPackage(name)
    private fun report() = org.json.JSONObject(sent["phone_report"]!!).getJSONObject("p")

    /** The phone says which one it is and whether its recordings can be saved: once, again when something changed, otherwise twice a day. */
    @Test fun phoneReport() {
        val app = ApplicationProvider.getApplicationContext<Application>(); val p = Prefs(app); fun n() = count("phone_report")
        dialer("com.samsung.android.dialer"); rec(9_000, 10 * 24 * 60.0); rec(9_000, 5.0, "/storage/emulated/0/Ringtones/Missed call.mp3"); p.callsWithoutRecording = 3
        work(); assertEquals(1, n()); var o = report(); val me = o.getString("device")
        assertEquals("com.samsung.android.dialer", o.getString("dialer")); assertTrue(o.getBoolean("can_read")); assertTrue(o.getBoolean("saving")); assertEquals(3, o.getInt("missing")); assertEquals(0, o.getInt("waiting"))
        assertEquals(BuildConfig.VERSION_CODE, o.getInt("version")); assertEquals("14", o.getString("android")); assertTrue(o.getString("model").isNotBlank()); assertTrue(me.length == 18); assertFalse(o.has("last_sent"))
        assertEquals("the recording of ten days ago, not the ringtone", 10.0, (System.currentTimeMillis() - o.getLong("newest")) / 86_400_000.0, 0.01)
        assertFalse("no names, numbers or file names", Regex("Karthik|97890|storage|m4a|Priya|u1").containsMatchIn(sent["phone_report"]!!))
        repeat(3) { work() }; p.callsWithoutRecording = 4; work(); assertEquals("nothing new", 1, n())
        p.callsWithoutRecording = 5; work(); assertEquals("five calls without one", 2, n()); assertEquals(5, report().getInt("missing"))
        p.callsWithoutRecording = 0; p.lastRecording = System.currentTimeMillis(); work(); work(); assertEquals("one came", 3, n()); assertTrue(report().getLong("last_sent") > 0); assertEquals(me, report().getString("device"))
        shadowOf(app).denyPermissions(Manifest.permission.READ_MEDIA_AUDIO); work(); o = report(); assertEquals("may not read them any more", 4, n()); assertFalse(o.getBoolean("can_read")); assertFalse(o.has("newest"))
        p.recordingsEnabled = false; work(); assertEquals("switched off", 5, n()); assertFalse(report().getBoolean("saving"))
        p.reportNext = System.currentTimeMillis() - 1; work(); work(); assertEquals("half a day later", 6, n())
        p.reportNext = System.currentTimeMillis() + 3 * 86_400_000L; work(); assertEquals("the clock was set back", 7, n())
        p.userId = "u9"; work(); work(); assertEquals("somebody else has the phone now", 8, n()); assertEquals(me, report().getString("device")); assertTrue(report().getBoolean("sees_calls"))
        shadowOf(app).denyPermissions(Manifest.permission.READ_CALL_LOG); work(); work(); assertEquals("may not even see the calls", 9, n()); assertFalse(report().getBoolean("sees_calls"))
        p.logout(); work(); assertEquals("signed out: nothing", 9, n())
    }

    /** The report never stands in the way: without an answer the check for calls is still fine, and it is not tried again within the hour. */
    @Test fun phoneReportFails() {
        val p = Prefs(ApplicationProvider.getApplicationContext()); failOnce = "phone_report"; p.callsWithoutRecording = 6
        assertEquals(ListenableWorker.Result.success(), work()); assertEquals("", p.lastError); assertTrue(p.lastRun > 0); assertEquals(1, count("phone_report"))
        p.recordingsEnabled = false; repeat(3) { work() }; assertEquals("not before an hour is over", 1, count("phone_report"))
        p.reportNext = System.currentTimeMillis() - 1; work(); work(); assertEquals(2, count("phone_report")); assertFalse(report().getBoolean("saving"))
    }

    /** Google's Phone app keeps its recordings to itself: no instructions that cannot help. */
    @Test fun phoneCannotRecord() {
        val p = Prefs(ApplicationProvider.getApplicationContext()); dialer("com.google.android.dialer"); p.callsWithoutRecording = 6
        val home = Robolectric.buildActivity(MainActivity::class.java).setup(); val a = home.get(); pass(1_000)
        assertTrue(find(a.window.decorView, "Your calls are not being recorded") != null && find(a.window.decorView, "Please tell your admin.") != null); shot(a, "13-cannot-record")
        assertTrue(clickText(a.window.decorView, "How?")); pass(500)
        fun says(t: String) = find(a.window.decorView, t) != null
        assertTrue(says("This phone makes its calls with Google's Phone app. That app keeps its recordings to itself, so Dialbook can't save them. Please tell your admin. To stop the reminder, tap here:"))
        assertTrue(says("Your admin sees on the Team page which phone this is and whether its recordings arrive.")); assertFalse(says("Allow all files")); shot(a, "14-status-cannot-record")
        dialer("com.samsung.android.dialer"); home.pause().resume(); clickText(a.window.decorView, "My leads"); pass(400); assertTrue(says("Switch it on in your Phone app."))
    }
}
