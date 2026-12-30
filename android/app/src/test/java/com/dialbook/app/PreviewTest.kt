package com.dialbook.app

import android.Manifest
import android.app.Activity
import android.app.Application
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import androidx.work.testing.WorkManagerTestInitHelper
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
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
import java.io.File
import java.io.FileOutputStream
import java.time.Duration
import java.util.concurrent.TimeUnit

class PreviewApp : Application() {
    override fun onCreate() { super.onCreate(); WorkManagerTestInitHelper.initializeTestWorkManager(this) }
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
    private fun count(part: String) = synchronized(asked) { asked.count { it.contains(part) } }

    @Before fun setUp() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path ?: ""
                asked.add(path)
                if (path.contains("/rpc/")) sent[path.substringAfter("/rpc/")] = request.body.clone().readUtf8()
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
                    path.contains("settings_lite") && scriptsV.isNotEmpty() -> """[{"data":{"company":"Global Gold Foundation","dispositions":$dispos},"v":"$scriptsV"}]"""
                    path.contains("s:data-") -> """[{"s":[{"name":"GAC Tamil","language":"Tamil","body":"Script $scriptsV"}],"v":"$scriptsV"}]"""
                    path.startsWith("/rest/v1/settings") -> """[{"data":{"company":"Global Gold Foundation","dispositions":$dispos,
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

    @After fun tearDown() { server.shutdown() }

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
}
