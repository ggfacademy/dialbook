package com.dialbook.app

import android.content.Intent
import android.os.Bundle
import android.text.InputType
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/* ------------------------------------------------------------------ */
/* One lead: details, call button, recent calls                        */
/* ------------------------------------------------------------------ */
class LeadActivity : BaseActivity() {
    private lateinit var leadId: String
    /** The lead's course (its campaign's course details), for the application form message. */
    var course = ""
    /** The course has no application form (Campaigns → Edit). */
    var noForm = false
    var formKind = ""
    /** The course's certificate specimen links and who gives the certificate (Campaigns → Edit). */
    var specimen = ""
    var certBy = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        leadId = intent.getStringExtra("lead_id") ?: run { finish(); return }
    }

    override fun onResume() {
        super.onResume()
        if (::leadId.isInitialized) load()
    }

    fun transfer(name: String) = transferImpl(leadId, name)

    private fun load() {
        val h = header()
        h.add(headerTop("Lead") { finish() })
        val hb = column(0); h.add(hb, 12)
        val c = shell(h)
        val box = column(0); c.add(box)
        // Back from a phone call: the lead is there at once, as it was; the CRM's answer replaces it when something is new.
        var shown = ""
        fun put(both: String) { if (both != shown) { shown = both; JSONObject(both).let { show(it.getJSONArray("lead"), it.getJSONArray("calls"), box, hb) } } }
        val last = Kept.last(this, "lead $leadId")
        if (last != null) put(last) else box.add(text("Loading…", 14f, MUTED))
        io({
            Api.loadSettings(this)
            Kept.get(this, "lead $leadId", 0) {
                val (l, calls) = Api.both({ Api.get(this, "/rest/v1/leads?select=*&id=eq.$leadId") },
                    { Api.get(this, "/rest/v1/calls?select=*&lead_id=eq.$leadId&order=started_at.desc&limit=20") })
                JSONObject().put("lead", JSONArray(l)).put("calls", JSONArray(calls)).toString()
            }
        }, { put(it) }, { e ->
            if (shown.isEmpty()) box.removeAllViews()
            box.addView(text((if (shown.isEmpty()) "" else "Not up to date. ") + (e.message ?: "Could not load this lead"), 15f, DANGER), 0)
        })
    }

    private fun show(arr: JSONArray, calls: JSONArray, box: LinearLayout, hb: LinearLayout) {
        val settings = try { JSONObject(Prefs(this).settingsJson) } catch (e: Exception) { JSONObject() }
        val dispos = try { JSONArray(Prefs(this).dispositions) } catch (e: Exception) { JSONArray() }
        box.removeAllViews(); hb.removeAllViews()
        if (arr.length() == 0) { box.add(text("This lead is not assigned to you any more.", 15f, MUTED)); return }
        val l = arr.getJSONObject(0)
        val name = l.optString("name").ifEmpty { "Unnamed" }
        val phone = l.optString("phone")
        val city = l.optString("city").let { if (it == "null") "" else it }
        val who = row()
        who.addView(avatar(name, 56, GOLD))
        val wc = column(0).apply { setPadding(dp(14), 0, 0, 0) }
        wc.add(text((if (l.optString("priority") == "hot") "🔥 " else "") + name, 22f, android.graphics.Color.WHITE, true))
        wc.add(text(phone + (if (city.isNotEmpty()) " · $city" else ""), 15f, ON_NAVY), 2)
        wc.add(pill(stageName(l, settings), NAVY, GOLD_HI), 8, 0f, android.view.ViewGroup.LayoutParams.WRAP_CONTENT)
        who.add(wc, 0, 1f)
        hb.add(who)

        val tiles = row().apply { gravity = android.view.Gravity.FILL_VERTICAL }
        tiles.add(tile(R.drawable.ic_call, "Call", android.graphics.Color.WHITE, CALL) { startCall(phone) }, 0, 1f)
        tiles.add(tile(R.drawable.ic_chat, "WhatsApp", CALL, CALL_SOFT) { openWhatsApp(phone) }, 8, 1f)
        tiles.add(tile(R.drawable.ic_chat, "Company WA", ACCENT, ACCENT_SOFT) { openWeb("wa:$leadId") }, 8, 1f)
        tiles.add(tile(R.drawable.ic_transfer, "Transfer", NAVY, android.graphics.Color.parseColor("#E6EAF4")) { transfer(name) }, 8, 1f)
        box.add(tiles)
        box.add(text("WhatsApp opens your own WhatsApp. Company WA sends templates from the company number, saved in the CRM.", 12f, MUTED), 6)
        val more = row()
        more.add(button("💬  Team chat", NAVY, false) { shareLeadInChat(leadId, name) }, 0, 1f)
        more.add(button("📄  Send form", ACCENT, false) { if (noForm) toast("This course has no application form") else sendApplicationForm(name, phone, course, formKind) }, 8, 1f)
        box.add(more, 10)
        box.add(button("🎓  Send certificate sample", NAVY, false) { sendCertificate(name, phone, course, certBy, specimen) }, 8)
        val fu = Fmt.parse(l.optString("next_follow_up_at"))
        if (fu > 0) {
            val late = fu < System.currentTimeMillis()
            val k = card(); val r = row()
            r.addView(icon(R.drawable.ic_clock, if (late) DANGER else ACCENT, 22))
            r.add(column(0).apply {
                setPadding(dp(12), 0, 0, 0)
                add(text(if (late) "Follow-up overdue" else "Next follow-up", 12f, MUTED, true))
                add(text(Fmt.when_(fu), 16f, if (late) DANGER else FG, true), 2)
            }, 0, 1f)
            k.add(r); box.add(k, 14)
        }
        if (l.optString("note").isNotEmpty()) {
            val k = card(); k.add(section("Notes")); k.add(text(l.optString("note"), 15f), 6); box.add(k, 12)
        }
        val scriptBox = column(0); box.add(scriptBox, 12)
        loadScript(scriptBox, l, settings)
        box.add(section("Recent calls"), 20)
        if (calls.length() == 0) box.add(text("No calls yet.", 14f, MUTED), 6)
        for (i in 0 until calls.length()) {
            val o = calls.getJSONObject(i)
            val k = card()
            val outcome = o.optString("outcome")
            val oname = if (outcome.isEmpty() || outcome == "null") "Outcome not logged" else dispoName(dispos, outcome)
            k.add(text(oname, 15f, FG, true))
            val src = when (o.optString("source")) { "phone" -> "Phone app"; "ai" -> "AI agent"; else -> "Logged by hand" }
            val rec = if (!o.isNull("recording_path") || !o.isNull("recording_url")) " · recorded" else ""
            k.add(text("${Fmt.when_(Fmt.parse(o.optString("started_at")))} · ${Fmt.dur(o.optLong("duration"))} · $src$rec", 13f, MUTED), 2)
            val note = o.optString("note"); if (note.isNotEmpty() && note != "null") k.add(text(note, 14f), 4)
            // on the person's own calls; managers and admins on every call (set_call_outcome refuses the rest)
            val me = Prefs(this)
            if ((outcome.isEmpty() || outcome == "null") && (o.optString("agent_id") == me.userId || me.role == "manager" || me.role == "admin")) {
                val callId = o.getString("id"); val d = o.optLong("duration"); val dir = o.optString("direction")
                k.add(button("Add outcome", ACCENT) {
                    startActivity(Intent(this, OutcomeActivity::class.java).putExtra("call_id", callId).putExtra("lead_name", name)
                        .putExtra("lead_id", leadId).putExtra("seconds", d).putExtra("direction", dir))
                }, 8)
            }
            box.add(k, 8)
        }
    }
}

/** The status as the website calls it: "Payment pending", "Converted", or "Old converted" (they joined a training with us before). */
internal fun stageName(l: JSONObject, settings: JSONObject): String {
    val id = l.optString("stage")
    val tags = l.optJSONArray("tags") ?: JSONArray()
    if (id == "won" && (0 until tags.length()).any { tags.optString(it) == "Old converted" }) return "Old converted"
    val all = settings.optJSONArray("stages") ?: JSONArray()
    val name = (0 until all.length()).mapNotNull { all.optJSONObject(it) }.firstOrNull { it.optString("id") == id }?.optString("name") ?: ""
    return name.ifEmpty { id.replace('_', ' ').replaceFirstChar { it.uppercase() } }
}

/** The best call script for this lead (Settings → Call scripts, then the program's own script). Tap to open or close it. */
private fun LeadActivity.loadScript(box: LinearLayout, l: JSONObject, settings: JSONObject) {
    val campId = l.optString("campaign_id").let { if (it == "null") "" else it }
    io({
        if (campId.isEmpty()) JSONArray() else JSONArray(Kept.get(this, "program $campId", 5 * 60_000L, true) { Api.get(this, "/rest/v1/campaigns?select=*&id=eq.$campId") })
    }, { arr ->
        val camp = if (arr.length() > 0) arr.getJSONObject(0) else JSONObject()
        val det = camp.optJSONObject("details") ?: JSONObject()
        val co = det.optString("course")
        course = co
        noForm = det.optString("form") == "none"; formKind = det.optString("form")
        specimen = det.optString("specimen"); certBy = det.optString("cert")
        val lang = l.optString("language").lowercase()
        var best: JSONObject? = null; var bs = -1
        val list = settings.optJSONArray("scripts") ?: JSONArray()
        for (i in 0 until list.length()) {
            val x = list.getJSONObject(i)
            if (x.optString("body").isBlank()) continue
            val xc = x.optString("campaign_id"); val xk = x.optString("course"); val xl = x.optString("language").lowercase()
            if (xc.isNotEmpty() && xc != campId) continue
            if (xk.isNotEmpty() && xk != co) continue
            if (xl.isNotEmpty() && xl != lang) continue
            val sc = (if (xc.isNotEmpty()) 8 else if (xk.isNotEmpty()) 4 else 0) + (if (xl.isNotEmpty()) 2 else 0)
            if (sc > bs) { bs = sc; best = x }
        }
        val campScript = camp.optString("script").let { if (it == "null") "" else it }
        val (title, body) = when {
            best != null && bs >= 4 -> best!!.optString("name").ifEmpty { "Call script" } to best!!.optString("body")
            campScript.isNotBlank() -> camp.optString("name") to campScript
            best != null -> best!!.optString("name").ifEmpty { "Call script" } to best!!.optString("body")
            else -> return@io
        }
        val first = firstName(l.optString("name")).ifEmpty { "there" }
        val filled = body.replace("{first_name}", first).replace("{name}", first)
            .replace("{program}", camp.optString("name")).replace("{city}", l.optString("city"))
            .replace("{agent}", Prefs(this).name).replace("{company}", settings.optString("company"))
            .replace("{course}", co.ifEmpty { camp.optString("name") })
            .replace("{fee}", det.optString("fee")).replace("{duration}", det.optString("duration"))
            .replace("{timing}", det.optString("timing")).replace("{dates}", det.optString("dates"))
            .replace("{venue}", det.optString("venue")).replace("{phone}", l.optString("phone"))
            .replace("{certificate}", det.optString("cert")).replace("{payment}", det.optString("payment"))
        val k = card()
        k.add(text("▸ Call script · $title", 15f, BaseActivity.ACCENT, true))
        val tv = text(filled, 15f, BaseActivity.FG).apply { visibility = android.view.View.GONE }
        k.add(tv, 6)
        k.setOnClickListener {
            val open = tv.visibility != android.view.View.VISIBLE
            tv.visibility = if (open) android.view.View.VISIBLE else android.view.View.GONE
            (k.getChildAt(0) as TextView).text = (if (open) "▾" else "▸") + " Call script · $title"
        }
        box.add(k)
    }, { /* no script */ })
}

/** Pass this lead to a colleague, with a reason (e.g. "Telugu lead"). */
private fun LeadActivity.transferImpl(leadId: String, leadName: String) {
    val me = Prefs(this).userId
    io({ JSONArray(Api.get(this, "/rest/v1/profiles?select=id,name,languages&active=eq.true&order=name.asc")) }, { arr ->
        val people = (0 until arr.length()).map { arr.getJSONObject(it) }.filter { it.optString("id") != me }
        if (people.isEmpty()) { toast("No colleagues to transfer to"); return@io }
        val labels = people.map { o ->
            val langs = o.optJSONArray("languages")?.let { a -> (0 until a.length()).joinToString(", ") { a.optString(it) } } ?: ""
            o.optString("name") + if (langs.isNotEmpty()) " ($langs)" else ""
        }.toTypedArray()
        android.app.AlertDialog.Builder(this).setTitle("Transfer $leadName to").setItems(labels) { _, which ->
            val to = people[which]
            val reason = android.widget.EditText(this).apply { hint = "Reason, e.g. Telugu lead"; setSingleLine() }
            android.app.AlertDialog.Builder(this).setTitle("Transfer to ${to.optString("name")}").setView(reason)
                .setPositiveButton("Transfer") { _, _ ->
                    val note = reason.text.toString().trim()
                    if (note.length < 2) { toast("Add a short reason"); return@setPositiveButton }
                    if (!Kept.due(this, "transfer $leadId", 60_000)) return@setPositiveButton   // already on its way
                    toast("Transferring…")
                    io({
                        Kept.changed()
                        try { Api.rpc(this, "transfer_lead", JSONObject().put("p_lead", leadId).put("p_to", to.optString("id")).put("p_note", note)) }
                        catch (e: Exception) { Kept.dueAgain(this, "transfer $leadId"); throw e }
                        Kept.changed()
                    }, {
                        toast("Transferred to ${to.optString("name")}"); finish()
                    }, { e -> toast(if (e is ApiError && e.code == 404) "Ask your admin to run supabase/transfer.sql" else (e.message ?: "Could not transfer")) })
                }.setNegativeButton("Cancel", null).show()
        }.setNegativeButton("Cancel", null).show()
    })
}

fun dispoName(dispos: JSONArray, id: String): String {
    for (i in 0 until dispos.length()) { val d = dispos.getJSONObject(i); if (d.optString("id") == id) return d.optString("name") }
    return id
}

/* ------------------------------------------------------------------ */
/* After a call: pick the outcome, notes and follow-up                 */
/* ------------------------------------------------------------------ */
class OutcomeActivity : BaseActivity() {
    private var picked: JSONObject? = null
    private var followUp: Long = 0
    private var fuLabel: TextView? = null
    private val dispoViews = mutableListOf<Pair<String, TextView>>()
    private var lostReason = ""
    private var lostBox: LinearLayout? = null
    private val reasonViews = mutableListOf<Pair<String, TextView>>()
    /** The lead has no program yet: ask which one they want. null = not answered, "" = Not sure yet. */
    private var progLead = ""
    private var program: String? = null
    /** Asked a moment ago on the "New number" screen: ask again only if the outcome needs a program. */
    private var progLater = false
    private var progWrap: LinearLayout? = null
    /** Interested, Payment pending and Converted need the program they want ("Not sure yet" is not enough). */
    private fun hot(d: JSONObject?) = d != null && d.optString("stage") in setOf("interested", "negotiation", "won")
    /** They joined a training with us before (supabase/old-converted.sql): no follow-up, and nobody asks which program they want. */
    private fun old(d: JSONObject?) = d != null && d.optString("id") == "old_converted"
    /** Can they attend the dates, is the fee OK: asked for Interested and Payment pending. A call that confirms
     *  both (these or the next dates, fee Yes) is what the ads count as a qualified lead (supabase/qualified-lead.sql). */
    private var scrLead = ""
    private var scrBox: LinearLayout? = null
    private var dates = ""; private var fee = ""
    private var dates0 = ""; private var fee0 = ""
    /** What this lead still has to be asked is on the screen (or can't be loaded): only then can Interested, Payment pending or Converted be saved. */
    private var asked = false
    private val opened = android.os.SystemClock.elapsedRealtime()
    private fun asksScreening(d: JSONObject?) = d != null && d.optString("stage") in setOf("interested", "negotiation")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val callId = intent.getStringExtra("call_id") ?: run { finish(); return }
        val leadName = intent.getStringExtra("lead_name") ?: "Lead"
        val seconds = intent.getLongExtra("seconds", 0)
        val h = header()
        h.add(headerTop("How did the call go?") { finish() })
        val hr = row()
        hr.addView(avatar(leadName, 48, GOLD))
        hr.add(column(0).apply {
            setPadding(dp(12), 0, 0, 0)
            add(text(leadName, 19f, android.graphics.Color.WHITE, true))
            add(text(if (seconds > 0) "Talked for ${Fmt.dur(seconds)}" else "The call did not connect", 14f, ON_NAVY), 2)
        }, 0, 1f)
        h.add(hr, 12)
        val c = shell(h)
        c.add(section("Call outcome"))

        val list = column(0); c.add(list, 8)
        list.add(text("Loading outcomes…", 14f, MUTED))
        lostBox = column(0).apply { visibility = android.view.View.GONE }
        c.add(lostBox!!, 14)
        val progBox = column(0).apply { visibility = android.view.View.GONE }
        progLater = intent.getBooleanExtra("program_asked", false)
        progWrap = column(0).apply { visibility = if (progLater) android.view.View.GONE else android.view.View.VISIBLE; add(progBox) }
        c.add(progWrap!!, 20)
        scrBox = column(0).apply { visibility = android.view.View.GONE }
        c.add(scrBox!!, 20)

        c.add(section("Next follow-up"), 20)
        val (hs, chips) = chipRow()
        val options = listOf("1 hr" to 1, "3 hrs" to 3, "Tomorrow 11 AM" to 24, "2 days" to 48, "1 week" to 168, "None" to 0)
        options.forEachIndexed { i, (label, hrs) -> chips.add(chip(label, false) { setFollowUp(hrs) }, if (i == 0) 0 else 8) }
        c.add(hs, 8)
        fuLabel = text("No follow-up", 14f, MUTED); c.add(fuLabel!!, 6)

        val notes = input("Notes: what did they say?", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, 3)
        c.add(notes, 16)
        lateinit var save: TextView
        save = button("Save outcome", ACCENT) {
            val d = picked ?: run { toast("Pick an outcome first"); return@button }
            val askReason = needsReason(d)
            if (askReason && lostReason.isEmpty()) { toast("Pick why the lead is lost"); return@button }
            if (hot(d) && !asked && android.os.SystemClock.elapsedRealtime() - opened < 15_000) {   // a dead line never blocks saving
                toast("One moment, the questions for this lead are still loading"); return@button
            }
            val asking = progLead.isNotEmpty() && progBox.visibility == android.view.View.VISIBLE && progWrap?.visibility == android.view.View.VISIBLE
            if (asking && !askReason && d.optBoolean("connected")) {
                if (program == null) { toast("Pick the program they want, or Not sure yet"); return@button }
                if (program == "" && hot(d)) { toast("“Not sure yet” isn't enough for ${d.optString("name")}: pick the program they want"); return@button }
            }
            val args = JSONObject().put("p_call", callId).put("p_outcome", d.getString("id")).put("p_note", notes.text.toString().trim())
                .put("p_follow_up", if (followUp > 0 && !old(d)) Fmt.iso(followUp) else JSONObject.NULL)
            val leadId = intent.getStringExtra("lead_id") ?: ""
            val prog = if (old(d)) "" else program ?: ""
            val scrSet = scrLead.isNotEmpty() && scrBox?.visibility == android.view.View.VISIBLE && (dates != dates0 || fee != fee0)
            val scrArgs = JSONObject().put("p_lead", scrLead).put("p_dates", dates).put("p_fee", fee)
            val reason = lostReason; val forLead = progLead   // as they are now: the screen can still be tapped while this is saved
            fun state() = listOf(picked?.optString("id"), followUp / 60_000, notes.text.toString().trim(), program ?: "", lostReason,
                if (dates != dates0 || fee != fee0) "$dates $fee" else "").toString()
            val sent = state()
            saving(save, "Saving…", "The outcome for $leadName was not saved", {
                Api.rpc(this, "set_call_outcome", args)
                if (scrSet) {
                    try { Api.rpc(this, "set_lead_screening", scrArgs) }
                    catch (e: ApiError) { if (e.code != 404) throw e }   // database not updated yet
                }
                if (askReason && leadId.isNotEmpty()) {
                    try { Api.rpc(this, "set_lost_reason", JSONObject().put("p_lead", leadId).put("p_reason", reason)) }
                    catch (e: ApiError) { if (e.code != 404) throw e }   // database not updated yet
                }
                if (prog.isNotEmpty() && forLead.isNotEmpty()) {
                    try { Api.rpc(this, "set_lead_program", JSONObject().put("p_lead", forLead).put("p_campaign", prog)) }
                    catch (e: ApiError) { if (e.code != 404) throw e }   // database not updated yet
                }
                Kept.changed(); Notify.cancel(this, callId)
            }, {
                if (state() == sent) { toast("Saved"); finish() }
                else toast("Saved, but you changed something since: tap Save outcome again")
            }, "Saved")
        }
        c.add(save, 16)
        c.add(button("Later", ACCENT, false) { finish() }, 10)

        fun outcomes(arr: JSONArray) {
            list.removeAllViews(); dispoViews.clear()
            var r: LinearLayout? = null
            for (i in 0 until arr.length()) {
                val d = arr.getJSONObject(i)
                val dot = if (d.optBoolean("connected")) CALL else WARN
                val label = android.text.SpannableStringBuilder("●  " + d.optString("name")).apply {
                    setSpan(android.text.style.ForegroundColorSpan(dot), 0, 1, 0)
                }
                val v = text("", 15f, FG, true).apply {
                    text = label; minHeight = dp(64); gravity = android.view.Gravity.START or android.view.Gravity.CENTER_VERTICAL
                    background = rounded(SURFACE, LINE, 14); setPadding(dp(14), dp(12), dp(12), dp(12))
                    isClickable = true; setOnClickListener { pick(d) }
                }
                if (i % 2 == 0) { r = row().apply { gravity = android.view.Gravity.FILL_VERTICAL }; list.add(r!!, if (i == 0) 0 else 8) }
                r!!.add(v, if (i % 2 == 0) 0 else 8, 1f)
                dispoViews.add(d.getString("id") to v)
            }
            if (arr.length() % 2 == 1) r?.add(android.view.View(this), 8, 1f)
            if (arr.length() == 0) list.add(text("Could not load outcomes. Check your internet and reopen this screen.", 14f, DANGER))
        }
        // The outcomes are there at once, from the phone's own copy; a change in the CRM's settings replaces them unless one is picked already.
        val own = try { JSONArray(Prefs(this).dispositions) } catch (e: Exception) { JSONArray() }
        if (own.length() > 0) outcomes(own)
        io({ Api.loadDispositions(this) }, { arr -> if (own.length() == 0 || (picked == null && arr.toString() != own.toString())) outcomes(arr) })

        // A lead without a program (a new caller, a "Hello, can I get more info?" chat): ask which one they want.
        // Right after the "New number" screen it is asked again only for Interested, Payment pending or Converted.
        // The lead's answers so far (from the lead form, or an earlier call) are shown when Interested or Payment pending is picked.
        io({
            val lid = (intent.getStringExtra("lead_id") ?: "").ifEmpty {
                JSONArray(Api.get(this, "/rest/v1/calls?select=lead_id&id=eq.$callId")).optJSONObject(0)?.optString("lead_id") ?: ""
            }
            if (lid.isEmpty() || lid == "null") JSONObject()
            else try { JSONArray(Api.get(this, "/rest/v1/leads?select=id,campaign_id,screen_dates,screen_fee&id=eq.$lid")).optJSONObject(0) ?: JSONObject() }
            catch (e: ApiError) {
                if (e.code != 400) throw e   // database not updated yet: only the program
                (JSONArray(Api.get(this, "/rest/v1/leads?select=id,campaign_id&id=eq.$lid")).optJSONObject(0) ?: JSONObject()).put("no_screening", true)
            }
        }, { l ->
            val id = l.optString("id")
            if (id.isNotEmpty() && id != "null") {
                val camp = l.optString("campaign_id")
                if (camp.isEmpty() || camp == "null") { progLead = id; programChoices(progBox, { asked = true }) { program = it } }
                if (!l.optBoolean("no_screening")) {
                    scrLead = id
                    dates0 = l.optString("screen_dates").let { if (it == "null") "" else it }
                    fee0 = l.optString("screen_fee").let { if (it == "null") "" else it }
                    dates = dates0; fee = fee0
                    scrBox?.let { screeningChoices(it) }
                    if (asksScreening(picked)) scrBox?.visibility = android.view.View.VISIBLE
                }
            }
            if (progLead.isEmpty()) asked = true
        }, { asked = true /* offline: no question */ })
    }

    private fun screeningChoices(box: LinearLayout) {
        box.removeAllViews()
        fun group(title: String, opts: List<Pair<String, String>>, cur: () -> String, set: (String) -> Unit, top: Int) {
            box.add(section(title), top)
            val (hs, chips) = chipRow()
            val views = mutableListOf<Pair<String, TextView>>()
            fun paint() {
                for ((id, tv) in views) {
                    val sel = id == cur()
                    tv.setTextColor(if (sel) ACCENT else FG)
                    tv.typeface = if (sel) boldFont else regularFont
                    tv.background = if (sel) rounded(ACCENT_SOFT, ACCENT, 20) else rounded(SURFACE, LINE, 20)
                }
            }
            opts.forEachIndexed { i, (id, label) ->
                val v = chip(label, false) { set(if (cur() == id) "" else id); paint() }
                chips.add(v, if (i == 0) 0 else 8); views.add(id to v)
            }
            paint(); box.add(hs, 8)
        }
        group("Can they attend the dates?", listOf("yes" to "Yes", "next" to "Next batch", "no" to "No"), { dates }, { dates = it }, 0)
        group("Is the fee OK?", listOf("yes" to "Yes", "discuss" to "Wants to discuss", "no" to "No"), { fee }, { fee = it }, 14)
        box.add(text("Can attend (these or the next dates) and fee Yes: the ads count this as a qualified lead.", 13f, MUTED), 8)
    }

    private fun needsReason(d: JSONObject) = d.optString("stage") == "lost" && d.optString("id") != "dnd" && !d.optString("name").contains("wrong", true)

    /** "Not interested" and other outcomes that close the lead: ask why (Settings → Lost reasons). */
    private fun showReasons(show: Boolean) {
        val box = lostBox ?: return
        box.visibility = if (show) android.view.View.VISIBLE else android.view.View.GONE
        if (!show) { lostReason = ""; return }
        if (box.childCount > 0) return
        val s = try { JSONObject(Prefs(this).settingsJson) } catch (e: Exception) { JSONObject() }
        val arr = s.optJSONArray("lostReasons")
        val reasons = if (arr != null && arr.length() > 0) (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
            else listOf("Fees too high", "Not interested now", "Joined another institute", "Venue too far", "Dates or timing not suitable", "Other")
        box.add(text("Why is the lead lost?", 15f, FG, true))
        reasonViews.clear()
        reasons.forEachIndexed { i, r ->
            val v = chip(r, false) {
                lostReason = r
                for ((name, tv) in reasonViews) {
                    val sel = name == r
                    tv.setTextColor(if (sel) ACCENT else FG)
                    tv.background = if (sel) rounded(ACCENT_SOFT, ACCENT, 20) else rounded(SURFACE, LINE, 20)
                }
            }
            v.gravity = android.view.Gravity.START or android.view.Gravity.CENTER_VERTICAL
            v.setPadding(dp(16), dp(10), dp(16), dp(10))
            box.add(v, if (i == 0) 8 else 6)
            reasonViews.add(r to v)
        }
    }

    private fun pick(d: JSONObject) {
        picked = d
        if (scrLead.isNotEmpty()) scrBox?.visibility = if (asksScreening(d)) android.view.View.VISIBLE else android.view.View.GONE
        if (progLater) {
            progWrap?.visibility = if (hot(d)) android.view.View.VISIBLE else android.view.View.GONE
            if (!hot(d)) program = null
        } else progWrap?.visibility = if (old(d)) android.view.View.GONE else android.view.View.VISIBLE
        showReasons(needsReason(d))
        for ((id, v) in dispoViews) {
            val sel = id == d.getString("id")
            v.setTextColor(if (sel) ACCENT else FG)
            v.background = if (sel) rounded(ACCENT_SOFT, ACCENT, 14).apply { setStroke(dp(2), ACCENT) } else rounded(SURFACE, LINE, 14)
        }
        if (d.optBoolean("fu") && followUp == 0L) setFollowUp(if (d.optBoolean("connected")) 24 else 3)
        if (!d.optBoolean("fu")) setFollowUp(0)
        if (old(d)) fuLabel?.text = "No more follow-ups: they joined a training with us before. Not counted as a new conversion."
    }

    private fun setFollowUp(hours: Int) {
        if (hours != 0 && old(picked)) { toast("Old converted: no follow-up needed"); return }
        followUp = when {
            hours == 0 -> 0
            hours >= 24 -> Calendar.getInstance().apply {
                add(Calendar.DAY_OF_YEAR, hours / 24); set(Calendar.HOUR_OF_DAY, 11); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0)
            }.timeInMillis
            else -> System.currentTimeMillis() + hours * 3_600_000L
        }
        fuLabel?.text = if (followUp == 0L) "No follow-up" else "Follow-up: " + Fmt.when_(followUp)
        fuLabel?.setTextColor(if (followUp == 0L) MUTED else ACCENT)
    }
}

/* ------------------------------------------------------------------ */
/* After a call with a number that is not in the CRM                   */
/* ------------------------------------------------------------------ */
class UnknownCallActivity : BaseActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val number = intent.getStringExtra("number") ?: run { finish(); return }
        val externalId = intent.getStringExtra("external_id") ?: run { finish(); return }
        val direction = intent.getStringExtra("direction") ?: "incoming"
        val start = intent.getLongExtra("start", 0)
        val seconds = intent.getLongExtra("seconds", 0)
        val digits = Fmt.digits(number)
        val h = header()
        h.add(headerTop("New number") { finish() })
        val what = when { direction == "missed" -> "Missed call"; seconds > 0 -> "Talked for ${Fmt.dur(seconds)}"; else -> "The call did not connect" }
        val hr = row()
        hr.addView(avatar("?", 48, WARN))
        hr.add(column(0).apply {
            setPadding(dp(12), 0, 0, 0)
            add(text(number, 21f, android.graphics.Color.WHITE, true))
            add(text("$what · ${Fmt.when_(start)}", 14f, ON_NAVY), 2)
        }, 0, 1f)
        h.add(hr, 12)
        val c = shell(h)
        c.add(text("This number is not in the CRM, so nothing about this call has been saved. Was it a customer enquiry?", 15f), 14)

        val name = input("Their name (optional)", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        c.add(name, 16)
        // Which program they want, so the lead lands in the right program (and gets its welcome messages)
        var program: String? = null
        val progBox = column(0)
        c.add(progBox, 16)
        programChoices(progBox) { program = it }

        // Where they heard about us. For a newspaper ad, which newspaper, so the ads can be compared.
        var fromPaper = false
        c.add(section("How did they hear about us?"), 18)
        val paper = input("Which newspaper? e.g. Dinamalar", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        val (paperScroll, paperChips) = chipRow()
        paper.visibility = android.view.View.GONE
        paperScroll.visibility = android.view.View.GONE
        val srcViews = mutableListOf<Pair<Boolean, TextView>>()
        val srcRow = row()
        for ((isPaper, label) in listOf(true to "Newspaper ad", false to "Something else")) {
            val v = chip(label, false) {
                fromPaper = isPaper
                for ((p, tv) in srcViews) {
                    val sel = p == isPaper
                    tv.setTextColor(if (sel) ACCENT else FG)
                    tv.typeface = if (sel) boldFont else regularFont
                    tv.background = if (sel) rounded(ACCENT_SOFT, ACCENT, 20) else rounded(SURFACE, LINE, 20)
                }
                paper.visibility = if (isPaper) android.view.View.VISIBLE else android.view.View.GONE
                paperScroll.visibility = if (isPaper && paperChips.childCount > 0) android.view.View.VISIBLE else android.view.View.GONE
                if (isPaper) paper.requestFocus()
            }
            srcRow.add(v, if (srcViews.isEmpty()) 0 else 8)
            srcViews.add(isPaper to v)
        }
        c.add(srcRow, 8)
        c.add(paper, 10)
        c.add(paperScroll, 8)
        // newspaper names the team has already used, one tap to fill in (and spelt the same way)
        io({ JSONArray(Api.rpc(this, "newspaper_names", JSONObject())) }, { arr ->
            for (i in 0 until minOf(arr.length(), 12)) {
                val n = arr.optString(i).trim()
                if (n.isEmpty()) continue
                paperChips.add(chip(n, false) { paper.setText(n); paper.setSelection(n.length) }, if (paperChips.childCount == 0) 0 else 8)
            }
            if (fromPaper && paperChips.childCount > 0) paperScroll.visibility = android.view.View.VISIBLE
        }, { })

        lateinit var addBtn: TextView
        addBtn = button("Add as lead", CALL) {
            if (seconds > 0 && program == null && progBox.visibility == android.view.View.VISIBLE) {
                toast("Pick the program they want, or Not sure yet"); return@button
            }
            if (fromPaper && paper.text.toString().isBlank()) { toast("Type which newspaper they saw the ad in"); return@button }
            val args = JSONObject().put("p_phone", number).put("p_name", name.text.toString().trim()).put("p_direction", direction)
                .put("p_started_at", Fmt.iso(start)).put("p_duration", seconds).put("p_external_id", externalId)
            program?.let { if (it.isNotEmpty()) args.put("p_campaign", it) }
            if (fromPaper) args.put("p_source", "NEWSPAPER").put("p_source_detail", paper.text.toString().trim())
            saving(addBtn, "Adding…", "$number was not added as a lead", {
                val o = JSONObject(Api.rpc(this, "add_call_lead", args))
                // the recording goes up in the background, so the next question is there at once
                if (seconds > 0 && Prefs(this).recordingsEnabled && !o.optBoolean("duplicate")) {
                    Recordings.addPending(this, o.getString("call_id"), start, seconds, digits)
                    SyncWorker.runSoon(this, 0)
                }
                Kept.changed()
                Prefs(this).removeUnknown(externalId, digits)
                Notify.cancelUnknown(this, externalId)
                o
            }, { o ->
                toast("Added as a lead. Its calls are saved from now on.")
                if (direction != "missed") {
                    startActivity(Intent(this, OutcomeActivity::class.java).putExtra("call_id", o.getString("call_id"))
                        .putExtra("lead_name", o.optString("lead_name")).putExtra("lead_id", o.optString("lead_id"))
                        .putExtra("seconds", seconds).putExtra("direction", direction).putExtra("program_asked", true))
                }
                finish()
            })
        }
        c.add(addBtn, 12)
        c.add(button("Personal call, don't save", ACCENT, false) {
            Prefs(this).addPersonal(digits)
            Prefs(this).removeUnknown(externalId, digits)
            Notify.cancelUnknown(this, externalId)
            toast("Not saved. You won't be asked about this number again.")
            finish()
        }, 10)
        c.add(button("Decide later", MUTED, false) { finish() }, 10)
        c.add(text("Personal calls and their recordings never leave your phone.", 13f, MUTED), 14)
    }
}
