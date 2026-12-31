class_name I18n
extends RefCounted
## Bilingual AR (RTL) / EN (LTR) localization manager for CEO Empire G2.
## Uses ONLY glyphs verified in ReadexPro-Arabic.woff2 + ReadexPro-Latin.woff2.

const SETTINGS_PATH := "user://settings_g2.json"

var lang: String = "ar"
var strings: Dictionary = {}


func _init() -> void:
	load_strings()
	load_saved_lang()


func load_strings() -> void:
	var f := FileAccess.open("res://data/strings_i18n.json", FileAccess.READ)
	if f:
		var parsed = JSON.parse_string(f.get_as_text())
		if parsed is Dictionary:
			strings = parsed


func load_saved_lang() -> void:
	if FileAccess.file_exists(SETTINGS_PATH):
		var f := FileAccess.open(SETTINGS_PATH, FileAccess.READ)
		if f:
			var parsed = JSON.parse_string(f.get_as_text())
			if parsed is Dictionary:
				var l := str(parsed.get("lang", "ar"))
				if l == "ar" or l == "en":
					lang = l


func set_lang(new_lang: String) -> void:
	lang = "en" if new_lang == "en" else "ar"
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"lang": lang}))


func toggle_lang() -> String:
	set_lang("en" if lang == "ar" else "ar")
	return lang


func is_rtl() -> bool:
	return lang == "ar"


func arrow_next() -> String:
	return "\u2066«\u2069" if lang == "ar" else "»"


func arrow_back() -> String:
	return "\u2066»\u2069" if lang == "ar" else "«"


func t(key: String, vars: Dictionary = {}) -> String:
	var entry = strings.get(key)
	var out: String = key
	if entry is Dictionary:
		out = str(entry.get(lang, entry.get("ar", key)))
	elif entry != null:
		out = str(entry)
	for k in vars.keys():
		out = out.replace("{" + str(k) + "}", str(vars[k]))
	return out


func pick(d: Dictionary, base_key: String) -> String:
	if lang == "en":
		var ek := base_key + "_en"
		if d.has(ek) and str(d[ek]) != "":
			return str(d[ek])
	var ak := base_key + "_ar"
	if d.has(ak) and str(d[ak]) != "":
		return str(d[ak])
	return str(d.get(base_key, ""))


func fmt_quarter(year: int, q: int) -> String:
	if lang == "ar":
		return "%d \u2066Q%d\u2069" % [year, q]
	return "%d Q%d" % [year, q]


static func bidi_ltr(s: String) -> String:
	## Isolates signed numbers, percentages, and Latin codes inside Arabic RTL strings.
	return "\u2066" + s + "\u2069"
