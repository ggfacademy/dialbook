package com.dialbook.app

import android.app.Activity
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The full CRM website. */
const val WEB_URL = "https://dialpro.globalgoldfoundation.com/"

/** First name for a greeting, "" when there is no real name ("New caller 1234", "Unnamed", ".", an email address, a company).
 *  The same rule as firstName in web/app.js and firstNameOf in the WhatsApp function. */
private val NO_NAME = Regex("^(whatsapp|new caller|unnamed|unknown|no name|hi|hello|ok|yes|no)[\\s\\d]*$|\\S@\\S|\\b(my|is|am|the|love|life|family|army|number|rules?|work|namah|business|group|marketing|school|college|estate|jewel\\w*|gold|limited|ltd|pvt|enterprises?|traders?|company|computers?|engineering|management|stores?|shop|fashions?|finance|bank|services|solutions|academy|institute)\\b", RegexOption.IGNORE_CASE)
fun firstName(name: String): String {
    val nm = java.text.Normalizer.normalize(name, java.text.Normalizer.Form.NFKC).trim()
    if (NO_NAME.containsMatchIn(nm)) return ""
    val title = Regex("(dr|mr|mrs|ms|miss|prof|adv|advocate|er|ca|smt)", RegexOption.IGNORE_CASE)
    val parts = nm.split(Regex("[\\s.]+")).map { w ->
        w.replace(Regex("(\\p{L})\\d.*"), "$1").replace(Regex("[^\\p{L}\\p{M}\u200c\u200d'-]|[\ufe00-\ufe0f]"), "")
            .replace(Regex("^\\P{L}+|['\u200c\u200d-]+$"), "")
    }.filter { it.length > 1 && !title.matches(it) }
    return parts.firstOrNull { it.length > 2 } ?: parts.firstOrNull() ?: ""
}

/** New versions of this app. The website says which one is the newest. The app stays open for days, so it looks not only when it starts but
 *  again whenever it comes to the front and the last look is three hours old. The home screen shows a bar until the new version is installed. */
object Updates {
    /** Where the website is (another address only in the tests). */
    @Volatile var site = WEB_URL
    private const val EVERY = 3 * 3600_000L
    @Volatile private var nextLook = 0L
    /** The version the question was already on the screen for: it comes once per version, and again when the app starts. */
    @Volatile var offered = 0L

    private fun now() = android.os.SystemClock.elapsedRealtime()
    fun due() = now() >= nextLook
    fun reset() { nextLook = 0; offered = 0 }

    fun mine(ctx: android.content.Context): Long =
        androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(ctx.packageManager.getPackageInfo(ctx.packageName, 0))

    /** The version that waits to be installed, 0 = none. */
    fun ready(ctx: android.content.Context): Long = Prefs(ctx).update.let { if (it > mine(ctx)) it else 0L }

    /** Asks the website. Every change of the website gets a new number too, so the number alone says little: only when the fingerprint of the
     *  app's own files ("app") is a different one, there is something to install. */
    fun look(ctx: android.content.Context): Long {
        nextLook = now() + 5 * 60_000L   // no internet: again in five minutes
        val c = java.net.URL(site + "download/version.json?t=" + System.currentTimeMillis()).openConnection() as java.net.HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000; c.useCaches = false
        val o = try { org.json.JSONObject(c.inputStream.bufferedReader().readText()) } finally { c.disconnect() }
        nextLook = now() + EVERY
        val app = o.optString("app")
        Prefs(ctx).update = if (app.isNotEmpty() && app == BuildConfig.APP_TREE) 0L else o.optLong("code")
        return ready(ctx)
    }
}

/** For what is being saved: it goes on when the screen is closed. */
private val savingScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

/** A downloaded update waiting for "Allow from this source" (Android 8+), installed when the person comes back. */
private var pendingApk: String? = null

/** Shared look and helpers for every screen. Views are built in code to keep the app small. */
open class BaseActivity : Activity() {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    companion object {
        val BG = Color.parseColor("#F6F9FB")
        val SURFACE = Color.WHITE
        val FG = Color.parseColor("#1F2937")
        val MUTED = Color.parseColor("#667180")
        val LINE = Color.parseColor("#E3EAEF")
        val ACCENT = Color.parseColor("#1F86D8")
        val ACCENT_SOFT = Color.parseColor("#E5F2FB")
        val CALL = Color.parseColor("#178A57")
        val DANGER = Color.parseColor("#BD3434")
        val NAVY = Color.parseColor("#14967E")      // header bands run teal → blue (NAVY → NAVY2); status bar
        val NAVY2 = Color.parseColor("#1C75C9")     // tab bar
        val GOLD = Color.parseColor("#0B5E8F")      // avatar on the header band
        val GOLD_HI = Color.parseColor("#FFFFFF")   // selected tab, highlights on the header band
        val ON_NAVY = Color.parseColor("#E3F4F8")
        val CALL_SOFT = Color.parseColor("#E1F3E8")
        val WARN = Color.parseColor("#A86300")
        val AVATAR = intArrayOf(0xFF3A7BD5.toInt(), 0xFF12834A.toInt(), 0xFF946600.toInt(), 0xFF8A4FC4.toInt(),
            0xFF0E7C7B.toInt(), 0xFFBD3434.toInt(), 0xFF5B6B8C.toInt(), 0xFFB8860B.toInt())
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = NAVY
    }

    override fun onDestroy() { scope.cancel(); super.onDestroy() }

    fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    /** DM Sans, the same font as the website (res/font). */
    val regularFont: Typeface by lazy { try { resources.getFont(R.font.dm_sans_regular) } catch (e: Exception) { Typeface.DEFAULT } }
    val boldFont: Typeface by lazy { try { resources.getFont(R.font.dm_sans_semibold) } catch (e: Exception) { Typeface.DEFAULT_BOLD } }

    fun <T> io(work: suspend () -> T, done: (T) -> Unit, failed: (Exception) -> Unit = { toast(it.message ?: "Something went wrong") }) {
        scope.launch {
            try {
                val r = withContext(Dispatchers.IO) { work() }
                done(r)
            } catch (e: kotlinx.coroutines.CancellationException) { throw e   // the screen was closed
            } catch (e: Exception) {
                if (e is ApiError && e.code == 401) { Prefs(this@BaseActivity).logout() }
                failed(e)
            }
        }
    }

    /** Like [io], for a button that saves: it shows [busy] ("Saving…") and takes no second tap until the CRM has answered. When it did not
     *  work, the button is back and everything on the screen is still there. Closing the screen does not stop it: [work] runs to its end,
     *  and if it fails then, a message says so ([failed] and the reason); if it works, [saved] says that. */
    fun <T> saving(btn: TextView, busy: String, failed: String, work: suspend () -> T, done: (T) -> Unit, saved: String = "") {
        if (!btn.isEnabled) return
        val label = btn.text
        btn.isEnabled = false; btn.alpha = .6f; btn.text = busy
        Kept.changed()   // the screen may be closed while this is on its way: the lists are asked again
        savingScope.launch {
            try {
                val r = withContext(Dispatchers.IO) { work() }
                if (!isDestroyed) done(r) else if (saved.isNotEmpty()) Toast.makeText(applicationContext, saved, Toast.LENGTH_LONG).show()
            } catch (e: Exception) {
                if (e is ApiError && e.code == 401) Prefs(this@BaseActivity).logout()
                val why = e.message ?: "Something went wrong"
                Toast.makeText(applicationContext, if (isDestroyed) "$failed: $why" else why, Toast.LENGTH_LONG).show()
            }
            if (!isFinishing) { btn.isEnabled = true; btn.alpha = 1f; btn.text = label }
        }
    }

    fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    fun rounded(fill: Int, stroke: Int = 0, radius: Int = 12): GradientDrawable = GradientDrawable().apply {
        setColor(fill); cornerRadius = dp(radius).toFloat(); if (stroke != 0) setStroke(dp(1), stroke)
    }

    fun column(pad: Int = 16): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; setPadding(dp(pad), dp(pad), dp(pad), dp(pad))
    }

    fun row(): LinearLayout = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }

    fun text(s: String, size: Float = 15f, color: Int = FG, bold: Boolean = false): TextView = TextView(this).apply {
        text = s; textSize = size; setTextColor(color); typeface = if (bold) boldFont else regularFont
        setLineSpacing(0f, 1.15f)
    }

    fun heading(s: String) = text(s, 24f, FG, true).apply { setPadding(0, dp(4), 0, dp(8)) }

    fun button(label: String, color: Int = ACCENT, filled: Boolean = true, onClick: () -> Unit): TextView = TextView(this).apply {
        text = label; textSize = 16f; gravity = Gravity.CENTER; typeface = boldFont
        setTextColor(if (filled) Color.WHITE else color)
        background = if (filled) rounded(color, 0, 14) else rounded(SURFACE, LINE, 14)
        setPadding(dp(16), dp(13), dp(16), dp(13))
        isClickable = true; isFocusable = true
        setOnClickListener { onClick() }
    }

    fun chip(label: String, selected: Boolean, onClick: () -> Unit): TextView = TextView(this).apply {
        text = label; textSize = 14f; gravity = Gravity.CENTER
        setTextColor(if (selected) Color.WHITE else FG)
        typeface = if (selected) boldFont else regularFont
        background = if (selected) rounded(NAVY, NAVY, 20) else rounded(SURFACE, LINE, 20)
        setPadding(dp(14), dp(8), dp(14), dp(8))
        setOnClickListener { onClick() }
    }

    fun input(hint: String, type: Int = InputType.TYPE_CLASS_TEXT, lines: Int = 1): EditText = EditText(this).apply {
        this.hint = hint; inputType = type; textSize = 16f; setTextColor(FG); setHintTextColor(MUTED); typeface = regularFont
        background = rounded(SURFACE, LINE, 12); setPadding(dp(14), dp(12), dp(14), dp(12))
        if (lines > 1) { minLines = lines; gravity = Gravity.TOP or Gravity.START
            inputType = type or InputType.TYPE_TEXT_FLAG_MULTI_LINE }
    }

    fun card(): LinearLayout = column(14).apply { background = rounded(SURFACE, LINE, 16); elevation = dp(1).toFloat() }

    /** A white icon from res/drawable, tinted. */
    fun icon(res: Int, color: Int, size: Int = 22): ImageView = ImageView(this).apply {
        setImageResource(res); imageTintList = ColorStateList.valueOf(color)
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
    }

    /** Round badge with a person's initials, coloured from their name. */
    fun avatar(name: String, size: Int = 44, color: Int = 0): TextView = TextView(this).apply {
        val n = name.trim().ifEmpty { "?" }
        text = n.split(Regex("\\s+")).take(2).joinToString("") { it.take(1) }.uppercase()
        textSize = size / 3.2f; typeface = boldFont; gravity = Gravity.CENTER; setTextColor(Color.WHITE)
        var h = 0; for (c in n) h = h * 31 + c.code
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(if (color != 0) color else AVATAR[Math.floorMod(h, AVATAR.size)]) }
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
    }

    /** Small rounded label, e.g. a stage. */
    fun pill(label: String, fg: Int, bg: Int): TextView = text(label, 12f, fg, true).apply {
        background = rounded(bg, 0, 20); setPadding(dp(10), dp(3), dp(10), dp(3))
    }

    /** Round green Call button. */
    fun callButton(phone: String, size: Int = 48): View = FrameLayout(this).apply {
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(CALL) }
        elevation = dp(2).toFloat()
        addView(icon(R.drawable.ic_call, Color.WHITE, size / 2), FrameLayout.LayoutParams(dp(size / 2), dp(size / 2), Gravity.CENTER))
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
        isClickable = true; contentDescription = "Call"
        setOnClickListener { startCall(phone) }
    }

    /** Square action tile with an icon above its label (lead screen actions). */
    fun tile(res: Int, label: String, fg: Int, bg: Int, onClick: () -> Unit): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
        background = rounded(bg, 0, 16); setPadding(dp(6), dp(12), dp(6), dp(10)); minimumHeight = dp(80)
        addView(icon(res, fg, 24))
        addView(text(label, 12f, fg, true).apply { gravity = Gravity.CENTER; setPadding(0, dp(6), 0, 0) })
        isClickable = true; setOnClickListener { onClick() }
    }

    /** Navy header band at the top of a screen. */
    fun header(): LinearLayout = column(0).apply {
        background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(NAVY, NAVY2))
        setPadding(dp(18), dp(16), dp(18), dp(18))
    }

    /** Back arrow + title for a navy header. */
    fun headerTop(title: String, onBack: (() -> Unit)? = null): LinearLayout = row().apply {
        if (onBack != null) {
            val b = FrameLayout(this@BaseActivity).apply {
                background = rounded(Color.argb(30, 255, 255, 255), 0, 20)
                addView(icon(R.drawable.ic_back, Color.WHITE, 22), FrameLayout.LayoutParams(dp(22), dp(22), Gravity.CENTER))
                isClickable = true; contentDescription = "Back"; setOnClickListener { onBack() }
            }
            addView(b, LinearLayout.LayoutParams(dp(40), dp(40)))
        }
        addView(text(title, 15f, ON_NAVY, true).apply { setPadding(dp(if (onBack != null) 12 else 0), 0, 0, 0) },
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    }

    /** Bottom tab bar: (key, label, icon). */
    fun bottomNav(items: List<Triple<String, String, Int>>, current: String, badges: Map<String, Int> = emptyMap(), onPick: (String) -> Unit): LinearLayout = row().apply {
        setBackgroundColor(NAVY2); setPadding(dp(6), dp(6), dp(6), dp(8)); elevation = dp(8).toFloat()
        for ((key, label, res) in items) {
            val on = key == current
            val cell = LinearLayout(this@BaseActivity).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                setPadding(dp(4), dp(6), dp(4), dp(6))
                if (on) background = rounded(Color.argb(46, 255, 255, 255), 0, 14)
                val ic = FrameLayout(this@BaseActivity)
                ic.addView(icon(res, if (on) GOLD_HI else ON_NAVY, 24), FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER))
                val n = badges[key] ?: 0
                if (n > 0) ic.addView(text(if (n > 99) "99+" else n.toString(), 10f, Color.WHITE, true).apply {
                    gravity = Gravity.CENTER; background = rounded(DANGER, 0, 10); setPadding(dp(5), 0, dp(5), 0); minWidth = dp(18)
                }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(18), Gravity.TOP or Gravity.END))
                addView(ic, LinearLayout.LayoutParams(dp(44), dp(28)))
                addView(text(label, 11f, if (on) GOLD_HI else ON_NAVY, on).apply { gravity = Gravity.CENTER })
                isClickable = true; setOnClickListener { onPick(key) }
            }
            addView(cell, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(2); marginEnd = dp(2) })
        }
    }

    /** Screen with a fixed header on top, a scrolling middle and an optional fixed bar at the bottom. Returns the middle column. */
    fun shell(top: View?, bottom: View? = null): LinearLayout {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(BG) }
        if (top != null) root.addView(top, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        val content = column(16)
        val sv = ScrollView(this).apply { setBackgroundColor(BG); isFillViewport = true; addView(content) }
        root.addView(sv, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        if (bottom != null) root.addView(bottom, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        window.navigationBarColor = if (bottom != null) NAVY2 else Color.WHITE
        setContentView(root)
        return content
    }

    /** Section title inside a page. */
    fun section(s: String) = text(s.uppercase(), 12f, MUTED, true).apply { letterSpacing = 0.08f; setPadding(dp(2), 0, 0, 0) }

    fun LinearLayout.add(v: View, top: Int = 0, weight: Float = 0f, width: Int = ViewGroup.LayoutParams.MATCH_PARENT): View {
        val lp = if (orientation == LinearLayout.HORIZONTAL)
            LinearLayout.LayoutParams(if (weight > 0) 0 else ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, weight)
        else LinearLayout.LayoutParams(width, ViewGroup.LayoutParams.WRAP_CONTENT)
        if (orientation == LinearLayout.HORIZONTAL) lp.marginStart = dp(top) else lp.topMargin = dp(top)
        addView(v, lp); return v
    }

    fun chipRow(): Pair<HorizontalScrollView, LinearLayout> {
        val inner = row()
        val hs = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(inner) }
        return hs to inner
    }

    /** Puts a scrolling page on screen and returns its content column. */
    fun page(): LinearLayout {
        val root = column(16).apply { setBackgroundColor(BG) }
        val sv = ScrollView(this).apply { setBackgroundColor(BG); isFillViewport = true; addView(root) }
        setContentView(sv)
        return root
    }

    /** "Which program do they want?" for a lead without one: the CRM's programs, then "Not sure yet".
     *  [onPick] gets the program's id, or "" for Not sure yet. Stays hidden when the programs can't be loaded.
     *  [ready]: the question is on the screen, or can't be asked. */
    fun programChoices(box: LinearLayout, ready: () -> Unit = {}, onPick: (String) -> Unit) {
        box.visibility = View.GONE
        io({ org.json.JSONArray(Kept.get(this, "programs", 5 * 60_000L, true) { Api.get(this, "/rest/v1/campaigns?select=id,name&active=eq.true&order=name.asc") }) }, { arr ->
            box.removeAllViews()
            val opts = (0 until arr.length()).map { arr.getJSONObject(it) }.filter { it.optString("id").isNotEmpty() }
                .map { it.optString("id") to it.optString("name") }
            if (opts.isNotEmpty()) {
                box.visibility = View.VISIBLE
                box.add(section("Which program do they want?"))
                val views = mutableListOf<Pair<String, TextView>>()
                (opts + ("" to "Not sure yet")).forEachIndexed { i, (id, label) ->
                    val v = chip(label, false) {
                        for ((vid, tv) in views) {
                            val sel = vid == id
                            tv.setTextColor(if (sel) ACCENT else FG)
                            tv.typeface = if (sel) boldFont else regularFont
                            tv.background = if (sel) rounded(ACCENT_SOFT, ACCENT, 20) else rounded(SURFACE, LINE, 20)
                        }
                        onPick(id)
                    }
                    v.gravity = Gravity.START or Gravity.CENTER_VERTICAL
                    v.setPadding(dp(16), dp(10), dp(16), dp(10))
                    box.add(v, if (i == 0) 8 else 6)
                    views.add(id to v)
                }
            }
            ready()
        }, { box.visibility = View.GONE; ready() })
    }

    fun startCall(phone: String) {
        Kept.dueAgain(this, "sync")   // look for this call the next time the home screen opens
        val uri = Uri.parse("tel:" + Fmt.e164(phone))
        val intent = if (has(android.Manifest.permission.CALL_PHONE)) Intent(Intent.ACTION_CALL, uri) else Intent(Intent.ACTION_DIAL, uri)
        try { startActivity(intent) } catch (e: Exception) { startActivity(Intent(Intent.ACTION_DIAL, uri)) }
    }

    /** Opens the full CRM website (WhatsApp inbox with templates, follow-ups, reports…) in the browser. */
    fun openWeb(hash: String = "") {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL + (if (hash.isNotEmpty()) "#$hash" else "")))) } catch (e: Exception) { toast("No browser found") }
    }

    fun openWhatsApp(phone: String, message: String = "") {
        val d = Fmt.e164(phone).filter { it.isDigit() }
        val q = if (message.isNotEmpty()) "?text=" + Uri.encode(message) else ""
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$d$q"))) } catch (e: Exception) { toast("WhatsApp is not installed") }
    }

    /** When the app starts, every three hours, and when the person taps Refresh / Check for update: if there is a newer
     *  version of the app, offer it. The update downloads inside the app and Android's installer puts it over this
     *  one: no browser, no uninstalling, and the login and data stay. */
    fun checkForUpdate(manual: Boolean = false) {
        if (android.os.Build.FINGERPRINT == "robolectric" && Updates.site == WEB_URL) return
        if (!manual && !Updates.due()) return
        io({ Updates.look(this) }, { latest ->
            showUpdate()
            if (latest > 0 && !isFinishing && (manual || Updates.offered != latest)) {
                Updates.offered = latest
                android.app.AlertDialog.Builder(this)
                    .setTitle("New version of the app")
                    .setMessage("An update is ready (version 1.$latest). Tap Update: it downloads here, then Android asks \"Do you want to update this app?\" Tap Update there too. No need to uninstall, and you stay logged in.")
                    .setPositiveButton("Update") { _, _ -> downloadUpdate(latest) }
                    .setNegativeButton("Later", null).show()
            } else if (latest == 0L && manual) toast("You have the latest version (1.${myVersion()})")
        }, { if (manual) toast("Could not check for updates. Check your internet and try again.") })
    }

    /** The home screen shows a bar as long as an update waits. */
    open fun showUpdate() {}

    fun myVersion(): Long = Updates.mine(this)

    /** Downloads the new version into the app's own storage, checks it really is newer, then hands it to Android's installer. */
    fun downloadUpdate(latest: Long) {
        val msg = text("Downloading the update…", 15f, FG).apply { setPadding(dp(24), dp(12), dp(24), dp(4)) }
        val dlg = android.app.AlertDialog.Builder(this).setTitle("Updating Dialbook").setView(msg).setCancelable(false).show()
        val f = java.io.File(java.io.File(cacheDir, "updates").apply { mkdirs() }, "dialbook.apk")
        io({
            // a new address each time, so no phone or network cache hands back the old version
            val c = java.net.URL(WEB_URL + "download/dialbook.apk?v=$latest&t=" + System.currentTimeMillis()).openConnection() as java.net.HttpURLConnection
            c.useCaches = false; c.setRequestProperty("Cache-Control", "no-cache"); c.connectTimeout = 15000; c.readTimeout = 30000
            try {
                val total = c.contentLengthLong
                c.inputStream.use { inp ->
                    f.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024); var done = 0L; var last = -1
                        while (true) {
                            val n = inp.read(buf); if (n < 0) break
                            out.write(buf, 0, n); done += n
                            if (total > 0) {
                                val pct = (done * 100 / total).toInt()
                                if (pct != last) { last = pct; runOnUiThread { msg.text = "Downloading the update… $pct%" } }
                            }
                        }
                    }
                }
            } finally { c.disconnect() }
            val got = packageManager.getPackageArchiveInfo(f.path, 0)?.let { androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(it) } ?: 0L
            if (got <= myVersion()) throw Exception("The website is still sending the old version. Try again in 10 minutes.")
            f
        }, { file -> if (dlg.isShowing) dlg.dismiss(); installApk(file) }, { e ->
            if (dlg.isShowing) dlg.dismiss()
            toast(e.message ?: "The download failed. Check your internet and try again.")
        })
    }

    /** Android asks once whether Dialbook may install updates; after that each update is one tap on Update. */
    fun installApk(f: java.io.File) {
        if (android.os.Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            pendingApk = f.path
            android.app.AlertDialog.Builder(this)
                .setTitle("One-time step")
                .setMessage("Android needs your OK for Dialbook to install its own updates. On the next screen, switch on \"Allow from this source\", then come back. The update continues by itself.")
                .setPositiveButton("Continue") { _, _ ->
                    try { startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
                    catch (e: Exception) { pendingApk = null; openApk() }
                }
                .setNegativeButton("Later") { _, _ -> pendingApk = null }.show()
            return
        }
        try {
            val uri = androidx.core.content.FileProvider.getUriForFile(this, "$packageName.files", f)
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) { openApk() }
    }

    override fun onResume() {
        super.onResume()
        // back from "Allow from this source": carry on with the update
        val path = pendingApk ?: return
        if (android.os.Build.VERSION.SDK_INT >= 26 && packageManager.canRequestPackageInstalls()) { pendingApk = null; installApk(java.io.File(path)) }
    }

    /** The old way, if the in-app install can't start: download in the browser (a new address each time, so never a cached old copy). */
    fun openApk() {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WEB_URL + "download/dialbook.apk?t=" + System.currentTimeMillis()))) } catch (e: Exception) { toast("No browser found") }
    }

    /** The course's certificate specimen (Campaigns → Edit) as links on WhatsApp. */
    fun sendCertificate(name: String, phone: String, course: String, certBy: String, specimen: String) {
        val links = specimen.split(Regex("[\\s,]+")).filter { it.isNotBlank() }.map { if (it.startsWith("http")) it else WEB_URL + it.trimStart('/') }
        if (links.isEmpty()) { toast("No certificate sample for this course yet. Ask your manager to add it."); return }
        val first = firstName(name).let { if (it.isEmpty()) "" else " $it" }
        openWhatsApp(phone, "Hello$first, here is a specimen (sample) of the certificate you receive after completing the ${course.ifEmpty { "our" }} course" +
            (if (certBy.isNotEmpty()) ", issued by $certBy" else "") + ":\n" + links.joinToString("\n"))
    }

    fun sendApplicationForm(name: String, phone: String, course: String = "", form: String = "") {
        val gj = form == "gjsci"
        val url = WEB_URL + "forms/" + (if (gj) "gjsci" else "msme") + "-application.html?n=" + Uri.encode(name) + "&p=" + Uri.encode(phone) +
            (if (course.isNotEmpty()) "&k=" + Uri.encode(course) else "")
        val first = firstName(name).let { if (it.isEmpty()) "" else " $it" }
        openWhatsApp(phone, "Hello$first, here is the ${if (gj) "GJSCI" else "MSME"} application form for the ${course.ifEmpty { "Gold Appraisal" }} course. Please fill it on your phone, tap \"Print / Save as PDF\", sign the printed ${if (gj) "pages and bring them" else "form and bring it"} on the first day of class with your photo, Aadhaar xerox and qualification certificate xerox:\n$url")
    }
}
