class_name EconomyCore
extends RefCounted
## CEO Empire (إمبراطورية CEO) — G2 Quarterly Historical Empire Core (2000 Q1 -> 2026 Q4 + Endless 2027+).
## Features:
##   - 108 quarterly turns (27 years, age 25 -> 51) + Endless 2027+ mode.
##   - 8 real-world global/regional macro shocks (incl. Enron 2001, 2003 FX, 2008 GFC, 2011, 2016/Carillion,
##     2020-2021 COVID-19 & Supply Chain, 2022-2024 Inflation/Rates, 2025-2026 AI & Smart Infra) with +-1Q jitter.
##   - 4-Tier scaled land price spectrum (25K-650K vs 240K free starting capital) & strict IAS 16 historical cost.
##   - 6-Contract multi-project tender pool (S0..S5) with 3 bid strategies, Bid Bond, LG 8% cash margin (20% face),
##     Overtrading risk, duration-scaled progress, while-loop IPC catch-up, and exact accrual (RE == V_bid - C).
##   - Age of Empires 3-Era progression (Startup -> Growth -> Empire) with utilization-tied HQ retainer.
##   - Game-First Optional 3-Line Smart Note (verdict + impact + real-world company case/theory ONLY when relevant).

const GRID_W := 12
const GRID_H := 12
const SAVE_PATH := "user://save_g2.json"
const SAVE_BAK_PATH := "user://save_g2.json.bak"
const LEGACY_G1_SAVE_PATH := "user://save_g1.json"

var config: Dictionary = {}
var theories_by_id: Dictionary = {}
var theories_list: Array = []

var rng := RandomNumberGenerator.new()
var seed_value: int = 424242

# Timeline & Era state
var turn_index: int = 0       # 0 = 2000 Q1, 107 = 2026 Q4
var max_turns: int = 108
var endless_mode: bool = false
var era: int = 1              # 1 Startup | 2 Growth | 3 Empire
var age: int = 25
var marital_status: String = "single"
var marriage_offered: bool = false
var marriage_pending: bool = false

# Action & wellness state
var ap: int = 6
var ap_max: int = 6
var energy: int = 85
var burnout: int = 10
var burnout_turns: int = 0
var reputation: int = 52
var governance_violations: int = 0
var actions_this_turn: int = 0
var neglected_turns: int = 0
var overtrading_active: bool = false

# Strictly separated wallets & accrual accounting
var company_cash: int = 240000
var lg_restricted_cash: int = 0
var personal_cash: int = 25000
var retained_earnings: int = 0
var negative_cash_turns: int = 0
var unbuilt_holding_fee_total: int = 0
var delivered_sla_clients: int = 0

# World & contract collections
var tiles: Array = []            # 144 dicts
var sites: Array = []            # active contracting sites
var delivered_sites: Array = []  # summary log of delivered contracts
var pending_bids: Array = []     # submitted bids awaiting next quarter resolution
var tender_cooldowns: Dictionary = {} # site_id -> turns remaining
var tender_cycles: Dictionary = {}    # site_id -> cycle counter
var receivables: Array = []      # maturing IPCs & retention refunds
var ledger: Array = []           # unified single-entry audit trail
var vo_pending: Dictionary = {}
var vo_triggered_sites: Dictionary = {}

# Historical shocks (2000-2026)
var shocks_schedule: Array = []       # [{id, start_turn, end_turn, def}]
var active_shocks: Array = []         # current turn's active shock defs
var upcoming_shock_signal: Dictionary = {}
var shocks_seen: Dictionary = {}      # id -> def (logged in notebook)
var shocks_survived: Dictionary = {}  # id -> true

# Game-first report & optional 3-line smart note
var last_report: Array = []   # <= 3 causal items {sev, tag_ar, tag_en, text_ar, text_en, theory_id}
var last_note: Dictionary = {} # {verdict_ar, verdict_en, impact_ar, impact_en, case_ar, case_en, theory_id}
var seen_theories: Dictionary = {}
var last_era_banner: int = 0  # set to 2 or 3 on turn advanced

# End state
var game_over: bool = false
var outcome: String = ""     # "completed" | "bankruptcy" | "burnout_collapse"
var rank: String = ""        # "legendary" | "thriving" | "stable" | "survived" | "failed"
var final_equity: int = 0

var stats := {
	"lands_bought": 0,
	"lands_sold": 0,
	"buildings_built": 0,
	"upgrades_done": 0,
	"positive_adjacencies": 0,
	"bids_submitted": 0,
	"bids_won": 0,
	"bids_lost": 0,
	"sites_completed": 0,
	"mega_completed": 0,
	"dividends_paid": 0,
	"owner_injected": 0,
	"rests_taken": 0,
	"overtrade_turns": 0,
	"ld_paid": 0
}


func _init() -> void:
	_load_static_data()


func _load_static_data() -> void:
	var f_grid := FileAccess.open("res://data/grid_g2.json", FileAccess.READ)
	if f_grid:
		var parsed = JSON.parse_string(f_grid.get_as_text())
		if parsed is Dictionary:
			config = parsed
	var f_th := FileAccess.open("res://data/theories_40.json", FileAccess.READ)
	if f_th:
		var parsed_th = JSON.parse_string(f_th.get_as_text())
		if parsed_th is Dictionary and parsed_th.has("theories"):
			theories_list = parsed_th["theories"]
			for t in theories_list:
				theories_by_id[str(t["id"])] = t


static func sanitize_text(raw: String, max_len: int = 120) -> String:
	var s := raw.strip_edges()
	var regex := RegEx.new()
	regex.compile("<[^>]*>")
	s = regex.sub(s, "", true)
	s = s.replace("javascript:", "").replace("JAVASCRIPT:", "")
	if s.length() > max_len:
		s = s.substr(0, max_len)
	return s


func get_year() -> int:
	return int(config.get("start_year", 2000)) + int(turn_index / 4)


func get_quarter() -> int:
	return (turn_index % 4) + 1


func get_ceo_salary() -> int:
	var arr: Array = config.get("ceo_salary_by_era", [4500, 6000, 8500])
	return int(arr[clampi(era - 1, 0, arr.size() - 1)])


func get_personal_living() -> int:
	var apt_opex := int(config.get("personal_living_base", 3000))
	var bdefs: Dictionary = config.get("buildings", {})
	if bdefs.has("apartment"):
		for t in tiles:
			if str(t["building"]) == "apartment":
				var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
				apt_opex = int(bdefs["apartment"]["opex"][lv_idx])
				break
	if marital_status == "married":
		apt_opex += int(config.get("marriage_living_add", 600))
	return apt_opex


func new_game(explicit_seed: int = 424242) -> void:
	seed_value = explicit_seed if explicit_seed != 0 else 424242
	rng.seed = seed_value
	turn_index = 0
	max_turns = int(config.get("max_turns", 108))
	endless_mode = false
	era = 1
	age = int(config.get("start_age", 25))
	marital_status = "single"
	marriage_offered = false
	marriage_pending = false
	ap_max = int(config.get("ap_per_turn", 6))
	ap = ap_max
	energy = 85
	burnout = 10
	burnout_turns = 0
	reputation = int(config.get("start_reputation", 52))
	governance_violations = 0
	actions_this_turn = 0
	neglected_turns = 0
	overtrading_active = false

	company_cash = int(config.get("start_company_cash", 240000))
	lg_restricted_cash = 0
	personal_cash = int(config.get("start_personal_cash", 25000))
	retained_earnings = 0
	negative_cash_turns = 0
	unbuilt_holding_fee_total = 0
	delivered_sla_clients = 0

	sites.clear()
	delivered_sites.clear()
	pending_bids.clear()
	tender_cooldowns.clear()
	tender_cycles.clear()
	receivables.clear()
	ledger.clear()
	vo_pending.clear()
	vo_triggered_sites.clear()
	active_shocks.clear()
	upcoming_shock_signal.clear()
	shocks_seen.clear()
	shocks_survived.clear()
	last_report.clear()
	last_note.clear()
	seen_theories.clear()
	last_era_banner = 0
	game_over = false
	outcome = ""
	rank = ""
	final_equity = 0

	stats = {
		"lands_bought": 0,
		"lands_sold": 0,
		"buildings_built": 0,
		"upgrades_done": 0,
		"positive_adjacencies": 0,
		"bids_submitted": 0,
		"bids_won": 0,
		"bids_lost": 0,
		"sites_completed": 0,
		"mega_completed": 0,
		"dividends_paid": 0,
		"owner_injected": 0,
		"rests_taken": 0,
		"overtrade_turns": 0,
		"ld_paid": 0
	}

	tiles.clear()
	var raw_tiles: Array = config.get("tiles", [])
	for rt in raw_tiles:
		tiles.append(rt.duplicate(true))

	# Schedule all 8 real-world historical shocks with deterministic +-1Q jitter
	shocks_schedule.clear()
	var raw_shocks: Array = config.get("shocks", [])
	for sd in raw_shocks:
		var jitter_val := 0
		if bool(sd.get("jitter", false)):
			jitter_val = rng.randi_range(-1, 1)
		var st := clampi(int(sd["base_turn"]) + jitter_val, 2, max_turns - 3)
		var dur := int(sd.get("duration", 3))
		shocks_schedule.append({
			"id": str(sd["id"]),
			"start_turn": st,
			"end_turn": st + dur - 1,
			"def": sd.duplicate(true)
		})

	# Opening ledger entries
	post_ledger_entry("company", "capital", company_cash, "رأس مال تأسيسي حر (يناير 2000)", "Free founding capital (Jan 2000)", -1, -1, false)
	post_ledger_entry("personal", "savings", personal_cash, "مدخراتك الشخصية (عمر 25 — أعزب)", "Personal savings (age 25, single)", -1, -1, false)

	_set_smart_note(
		"بداية رحلتك في يناير 2000 بمال حر — لا توجد مشاريع إجبارية.",
		"Your journey begins in Jan 2000 with free capital — no forced projects.",
		"اشترِ أرضًا تأسيسية (Tier 1) وقدّم على مناقصة من سوق المناقصات.",
		"Buy a Tier 1 yard plot and bid on your first contract from Tenders.",
		"اختيار حجم المشروع والمخاطرة أهم من سرعة البدء — سياسة الحفاظ على رأس المال العامل هي سر النجاة في أزمات 2001 و2008 و2020.",
		"Sizing your bids to working capital matters more than speed — disciplined liquidity carried survivors through 2001, 2008, and 2020.",
		"wc"
	)


func _set_smart_note(v_ar: String, v_en: String, i_ar: String, i_en: String, c_ar: String, c_en: String, tid: String = "") -> void:
	last_note = {
		"verdict_ar": v_ar,
		"verdict_en": v_en,
		"impact_ar": i_ar,
		"impact_en": i_en,
		"case_ar": c_ar,
		"case_en": c_en,
		"theory_id": tid
	}
	if tid != "" and theories_by_id.has(tid):
		seen_theories[tid] = true


func post_ledger_entry(wallet: String, category: String, amount: int, note_ar: String, note_en: String, tx: int, ty: int, is_profit_impact: bool = true) -> void:
	var w := "personal" if wallet == "personal" else "company"
	if w == "company" and is_profit_impact:
		retained_earnings += amount
	var bal := personal_cash if w == "personal" else company_cash
	ledger.push_front({
		"id": ledger.size() + 1,
		"turn": turn_index,
		"year": get_year(),
		"quarter": get_quarter(),
		"wallet": w,
		"category": sanitize_text(category, 24),
		"amount": amount,
		"balance_after": bal,
		"x": tx,
		"y": ty,
		"note_ar": sanitize_text(note_ar, 120),
		"note_en": sanitize_text(note_en, 120)
	})
	if ledger.size() > 80:
		ledger.resize(80)


func get_tile(x: int, y: int) -> Dictionary:
	if x < 0 or y < 0 or x >= GRID_W or y >= GRID_H:
		return {}
	return tiles[y * GRID_W + x]


func manhattan(x1: int, y1: int, x2: int, y2: int) -> int:
	return absi(x1 - x2) + absi(y1 - y2)


func min_dist_to_zone(x: int, y: int, target_zone: String) -> int:
	var best := 999
	for t in tiles:
		if str(t["zone"]) == target_zone:
			var d := manhattan(x, y, int(t["x"]), int(t["y"]))
			if d < best:
				best = d
	return best


func has_adjacent_owned(x: int, y: int) -> bool:
	for offset in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var nt := get_tile(x + offset.x, y + offset.y)
		if not nt.is_empty() and str(nt["owner"]) == "player":
			return true
	return false


func count_owned_in_tier(tier: int) -> int:
	var c := 0
	for t in tiles:
		if str(t["owner"]) == "player" and int(t.get("land_tier", 0)) == tier:
			c += 1
	return c


func owns_tier4() -> bool:
	return count_owned_in_tier(4) >= 1


func get_land_tier(x: int, y: int) -> int:
	var t := get_tile(x, y)
	if t.is_empty():
		return 0
	return int(t.get("land_tier", 0))


func get_hq_level() -> int:
	for t in tiles:
		if str(t["building"]) == "hq":
			return int(t["level"])
	return 1


func get_hq_tile() -> Dictionary:
	return get_tile(6, 6)


func is_hq_ready() -> bool:
	var hq := get_hq_tile()
	return not hq.is_empty() and int(hq.get("build_weeks_left", hq.get("build_turns_left", 0))) == 0


func get_building_level(b_id: String, require_ready: bool = true) -> int:
	var best := 0
	for t in tiles:
		if str(t["building"]) == b_id:
			if require_ready and int(t.get("build_turns_left", 0)) > 0:
				continue
			if int(t["level"]) > best:
				best = int(t["level"])
	return best


func has_synergy_complete() -> bool:
	return (
		get_building_level("warehouse", true) >= 2 and
		get_building_level("sales_office", true) >= 1 and
		get_building_level("showroom", true) >= 1
	)


func get_max_parallel_sites() -> int:
	if era >= 3:
		return 3
	if era == 2:
		return 2
	return 1


func get_collect_delay() -> int:
	var base_d := 0 if era >= 2 else 1
	for s in active_shocks:
		base_d += int(s.get("extra_delay", 0))
	return clampi(base_d, 0, 2)


func _current_land_discount() -> float:
	var disc := 0.0
	for s in active_shocks:
		var d := float(s.get("land_disc", 0.0))
		if d > disc:
			disc = d
	return disc


func _current_shock_cost_mul() -> float:
	var m := 1.0
	for s in active_shocks:
		m = maxf(m, float(s.get("cost_mul", 1.0)))
	return m


func _current_shock_progress_mul() -> float:
	var m := 1.0
	for s in active_shocks:
		var pm := float(s.get("progress_mul", 1.0))
		if pm < 1.0:
			m = minf(m, pm)
		elif m >= 1.0:
			m = maxf(m, pm)
	return m


func _current_private_prob_adj() -> float:
	var a := 0.0
	for s in active_shocks:
		a += float(s.get("private_prob_adj", 0.0))
	return a


func has_active_shock(shock_id: String) -> bool:
	for s in active_shocks:
		if str(s["id"]) == shock_id:
			return true
	return false


func get_land_price(x: int, y: int) -> Dictionary:
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "price": 0, "tier": 0, "locked": false, "reason_ar": "مربع خارج الخريطة", "reason_en": "Outside map"}
	var z := str(t["zone"])
	var tier := int(t.get("land_tier", 0))
	if tier == 0 or z not in ["A", "B", "C"]:
		return {"ok": false, "price": 0, "tier": 0, "locked": true, "reason_ar": "غير متاحة للشراء", "reason_en": "Not for sale"}
	if str(t["owner"]) == "player":
		return {"ok": false, "price": 0, "tier": tier, "locked": false, "reason_ar": "مملوكة لك بالفعل", "reason_en": "Already owned"}
	if str(t["owner"]) == "rival":
		return {"ok": false, "price": 0, "tier": tier, "locked": true, "reason_ar": "أرض منافس (متاحة بـ G4)", "reason_en": "Rival parcel (G4 M&A)"}

	var tiers_cfg: Dictionary = config.get("land_tiers", {})
	var tdef: Dictionary = tiers_cfg.get(str(tier), {"base": 88000, "min": 75000, "max": 135000, "min_era": 1, "min_rep": 0})
	var min_era := int(tdef.get("min_era", 1))
	var min_rep := int(tdef.get("min_rep", 0))
	var is_locked := (era < min_era or reputation < min_rep)

	var base := float(tdef.get("base", 88000))
	if tier == 4 and min_dist_to_zone(x, y, "W") > 1:
		base = float(tdef.get("park_base", 420000))

	var road_d := min_dist_to_zone(x, y, "R")
	var same_owned := count_owned_in_tier(tier)
	var adj_roads := 0
	var adj_amenity := false
	for offset in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var nt := get_tile(x + offset.x, y + offset.y)
		if not nt.is_empty():
			if str(nt["zone"]) == "R":
				adj_roads += 1
			if str(nt["zone"]) in ["G", "W"]:
				adj_amenity = true
	var mult := 1.0 + 0.08 * float(same_owned)
	if adj_roads >= 2:
		mult += 0.15
	if adj_amenity:
		mult += 0.10
	if road_d == 2:
		mult -= 0.10

	var raw_p := int(round(base * mult / 100.0)) * 100
	var final_price := clampi(raw_p, int(tdef.get("min", 25000)), int(tdef.get("max", 650000)))

	# 2008 GFC distress discount on Prime/Flagship Tier 3/4 parcels!
	var shock_disc := _current_land_discount()
	if shock_disc > 0.0 and tier >= 3:
		final_price = int(round(float(final_price) * (1.0 - shock_disc) / 100.0)) * 100

	if is_locked:
		return {
			"ok": false,
			"locked": true,
			"price": final_price,
			"tier": tier,
			"zone": z,
			"discounted": shock_disc > 0.0 and tier >= 3,
			"reason_ar": "يتطلب تصريح العصر %d وسمعة %d فأعلى" % [min_era, min_rep],
			"reason_en": "Requires Era %d & Rep >= %d" % [min_era, min_rep]
		}
	if road_d > 2 and not has_adjacent_owned(x, y):
		return {
			"ok": false,
			"locked": false,
			"price": final_price,
			"tier": tier,
			"zone": z,
			"discounted": shock_disc > 0.0 and tier >= 3,
			"reason_ar": "بعيدة عن الطريق — اشترِ قطعة وسيطة أولًا",
			"reason_en": "Too far from road — buy an adjacent plot first"
		}
	return {
		"ok": true,
		"locked": false,
		"price": final_price,
		"tier": tier,
		"zone": z,
		"discounted": shock_disc > 0.0 and tier >= 3,
		"reason_ar": "",
		"reason_en": ""
	}


func get_building_cost(b_id: String, target_lv: int, x: int, y: int) -> int:
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return 999999
	var cost := int(bdefs[b_id]["costs"][clampi(target_lv - 1, 0, 2)])
	var t := get_tile(x, y)
	if not t.is_empty() and b_id == "warehouse" and str(t["zone"]) == "C":
		cost = int(round(cost * 0.85))
	return cost


func preview_adjacency(b_id: String, level: int, x: int, y: int) -> Array:
	var notes: Array = []
	var t := get_tile(x, y)
	if t.is_empty():
		return notes
	var z := str(t["zone"])
	var lv_idx := clampi(level - 1, 0, 2)
	if b_id == "warehouse":
		var rng_d := 4 if level >= 3 else 3
		var disc: int = [3, 5, 7][lv_idx]
		if z == "A":
			notes.append({"text_ar": "غرامة بلدية بالمنطقة A (+25% تشغيل)", "text_en": "Zone A municipal fee (+25% OpEx)", "good": false, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text_ar": "خصم بناء صناعي −15%", "text_en": "Industrial build discount -15%", "good": true, "tx": x, "ty": y})
		for s in sites:
			if manhattan(x, y, int(s["x"]), int(s["y"])) <= rng_d:
				notes.append({"text_ar": "دعم %s: −%d%% هالك ونقل" % [str(s["id"]), disc], "text_en": "Covers %s: -%d%% waste/freight" % [str(s["id"]), disc], "good": true, "tx": int(s["x"]), "ty": int(s["y"])})
		for ot in tiles:
			if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(x, y, int(ot["x"]), int(ot["y"])) == 1:
				notes.append({"text_ar": "إزعاج قرب سكن/حديقة", "text_en": "Noise near home/park", "good": false, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "sales_office":
		if z == "A":
			notes.append({"text_ar": "استهداف A (4Ps/STP): +15% مبيعات وعطاءات", "text_en": "Zone A (4Ps/STP): +15% sales & bids", "good": true, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text_ar": "وصول عملاء أضعف بمنطقة C (−10%)", "text_en": "Lower client access in C (-10%)", "good": false, "tx": x, "ty": y})
		for ot in tiles:
			if str(ot["building"]) == "showroom" and manhattan(x, y, int(ot["x"]), int(ot["y"])) <= 2:
				notes.append({"text_ar": "تكامل مع معرض الصيانة: +10% إغلاق صفقات", "text_en": "Showroom synergy: +10% closing", "good": true, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "showroom":
		if min_dist_to_zone(x, y, "R") == 1:
			notes.append({"text_ar": "واجهة رئيسية: +8% عقود صيانة", "text_en": "Road frontage: +8% SLA yield", "good": true, "tx": x, "ty": y})
		if min_dist_to_zone(x, y, "G") <= 2 or min_dist_to_zone(x, y, "W") <= 2:
			notes.append({"text_ar": "محيط جذاب: +6% عائد صيانة", "text_en": "Scenic area: +6% SLA yield", "good": true, "tx": x, "ty": y})
		for ot in tiles:
			if str(ot["building"]) == "sales_office" and manhattan(x, y, int(ot["x"]), int(ot["y"])) <= 2:
				notes.append({"text_ar": "تكامل مع مكتب المبيعات: +10% صفقات", "text_en": "Sales Office synergy: +10% deals", "good": true, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "hq":
		for td in config.get("tenders", []):
			if manhattan(x, y, int(td["x"]), int(td["y"])) <= 2:
				notes.append({"text_ar": "إشراف مباشر على " + str(td["id"]), "text_en": "Direct oversight of " + str(td["id"]), "good": true, "tx": int(td["x"]), "ty": int(td["y"])})
	elif b_id == "apartment":
		if min_dist_to_zone(x, y, "G") <= 2 or min_dist_to_zone(x, y, "W") <= 2:
			notes.append({"text_ar": "قرب حديقة/ماء: +3 تعافٍ إضافي", "text_en": "Near park/water: +3 recovery", "good": true, "tx": x, "ty": y})

	if min_dist_to_zone(x, y, "R") >= 2:
		notes.append({"text_ar": "بعيد عن الطريق: +15% تشغيل", "text_en": "Off-road: +15% OpEx", "good": false, "tx": x, "ty": y})
	return notes


func can_place_building(b_id: String, x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason_ar": "انتهت الجولة", "reason_en": "Run ended"}
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return {"ok": false, "reason_ar": "مبنى غير معروف", "reason_en": "Unknown building"}
	if b_id == "showroom" and era < 2:
		return {"ok": false, "reason_ar": "يُفتح في العصر 2 (التوسع)", "reason_en": "Unlocks in Era 2 (Growth)"}
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "reason_ar": "خارج الخريطة", "reason_en": "Out of bounds"}
	if str(t["owner"]) != "player":
		return {"ok": false, "reason_ar": "أرض غير مملوكة", "reason_en": "Not owned"}
	if str(t["building"]) != "":
		return {"ok": false, "reason_ar": "المربع مشغول", "reason_en": "Tile occupied"}
	var ap_cost := int(bdefs[b_id]["ap"][0])
	var cost := get_building_cost(b_id, 1, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if ap < ap_cost:
		return {"ok": false, "reason_ar": "تحتاج %d AP" % ap_cost, "reason_en": "Need %d AP" % ap_cost}
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason_ar": "الرصيد الشخصي لا يكفي", "reason_en": "Low personal cash"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason_ar": "كاش الشركة لا يكفي", "reason_en": "Low company cash"}
	return {"ok": true, "cost": cost, "ap": ap_cost, "wallet": wallet, "reason_ar": "", "reason_en": ""}


func can_upgrade_tile(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason_ar": "انتهت الجولة", "reason_en": "Run ended"}
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player" or str(t["building"]) == "":
		return {"ok": false, "reason_ar": "لا يوجد مبنى للترقية", "reason_en": "No building"}
	if int(t.get("build_turns_left", 0)) > 0:
		return {"ok": false, "reason_ar": "قيد الإنشاء", "reason_en": "Under construction"}
	var b_id := str(t["building"])
	var lv := int(t["level"])
	if lv >= 3:
		return {"ok": false, "reason_ar": "أعلى مستوى (م3)", "reason_en": "Max level (Lv3)"}
	var next_lv := lv + 1
	if b_id != "hq" and next_lv > era:
		return {"ok": false, "reason_ar": "يتطلب العصر %d" % next_lv, "reason_en": "Requires Era %d" % next_lv}
	if b_id == "hq" and next_lv == 3 and era < 2:
		return {"ok": false, "reason_ar": "يتطلب العصر 2 أولًا", "reason_en": "Requires Era 2 first"}
	var bdefs: Dictionary = config.get("buildings", {})
	var ap_cost := int(bdefs[b_id]["ap"][next_lv - 1])
	var cost := get_building_cost(b_id, next_lv, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if ap < ap_cost:
		return {"ok": false, "reason_ar": "تحتاج %d AP" % ap_cost, "reason_en": "Need %d AP" % ap_cost}
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason_ar": "الرصيد الشخصي لا يكفي", "reason_en": "Low personal cash"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason_ar": "كاش الشركة لا يكفي", "reason_en": "Low company cash"}
	return {"ok": true, "cost": cost, "ap": ap_cost, "wallet": wallet, "next_lv": next_lv, "reason_ar": "", "reason_en": ""}


func buy_land(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP", "msg_en": "Need 1 AP"}
	var check := get_land_price(x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var price := int(check["price"])
	if company_cash < price:
		return {"ok": false, "msg_ar": "كاش الشركة لا يكفي", "msg_en": "Not enough company cash"}
	ap -= 1
	company_cash -= price
	var t := get_tile(x, y)
	t["owner"] = "player"
	t["purchase_price"] = price
	stats["lands_bought"] = int(stats["lands_bought"]) + 1
	actions_this_turn += 1
	var tier := int(check["tier"])
	post_ledger_entry("company", "land_buy", -price, "شراء أرض مستوى %d" % tier, "Buy Tier %d land" % tier, x, y, false)
	if bool(check.get("discounted", false)):
		_set_smart_note(
			"اقتنصت أرضًا مميزة بخصم الأزمة!",
			"You bought prime land at a crisis distress discount!",
			"انخفض السعر بفعل أزمة السوق — السيولة وقت الهبوط صنعت صفقة أصول.",
			"Market stress cut prices — holding cash paid off.",
			"Berkshire Hathaway (2008) استثمرت 5B$ في Goldman و3B$ في GE وقت الذعر مستفيدةً من احتياطي النقد.",
			"Berkshire Hathaway deployed cash into Goldman ($5B) & GE ($3B) during the Sep–Oct 2008 panic.",
			"npv"
		)
	return {"ok": true, "msg_ar": "تم شراء الأرض (T%d) بـ %s" % [tier, fmt_money(price)], "msg_en": "Bought Tier %d plot for %s" % [tier, fmt_money(price)]}


func sell_unbuilt_land(x: int, y: int) -> Dictionary:
	## Strict IAS 16: refunds 75% (asset swap), resets purchase_price = 0, posts ONLY net capital loss to RE.
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player" or str(t["building"]) != "":
		return {"ok": false, "msg_ar": "الأراضي الفارغة فقط", "msg_en": "Empty owned plots only"}
	var basis := int(t.get("purchase_price", 0))
	if basis <= 0:
		var tdef: Dictionary = config.get("land_tiers", {}).get(str(int(t.get("land_tier", 1))), {"base": 28000})
		basis = int(tdef.get("base", 28000))
	var refund := int(round(float(basis) * 0.75))
	var capital_loss := refund - basis # negative
	t["owner"] = "none"
	t["purchase_price"] = 0
	company_cash += refund
	retained_earnings += capital_loss
	stats["lands_sold"] = int(stats["lands_sold"]) + 1
	post_ledger_entry("company", "land_sell", refund, "استرداد بيع أرض فارغة (75% من التكلفة)", "Unbuilt land sale proceeds (75%)", x, y, false)
	post_ledger_entry("company", "land_loss", capital_loss, "خسارة رأسمالية من بيع أرض (−25%)", "Capital loss on land sale (-25%)", x, y, false)
	return {"ok": true, "msg_ar": "تم البيع واسترداد %s (خسارة %s)" % [fmt_money(refund), fmt_money(capital_loss)], "msg_en": "Sold for %s (loss %s)" % [fmt_money(refund), fmt_money(capital_loss)]}


func build_on_tile(b_id: String, x: int, y: int) -> Dictionary:
	var check := can_place_building(b_id, x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var bdefs: Dictionary = config.get("buildings", {})
	var cost := int(check["cost"])
	var wallet := str(check["wallet"])
	ap -= int(check["ap"])
	if wallet == "personal":
		personal_cash -= cost
	else:
		company_cash -= cost
	var t := get_tile(x, y)
	t["building"] = b_id
	t["level"] = 1
	t["build_turns_left"] = int(bdefs[b_id]["build_turns"][0])
	stats["buildings_built"] = int(stats["buildings_built"]) + 1
	actions_this_turn += 1
	var good_adj := 0
	for n in preview_adjacency(b_id, 1, x, y):
		if bool(n["good"]):
			good_adj += 1
	if good_adj > 0:
		stats["positive_adjacencies"] = int(stats["positive_adjacencies"]) + 1
	if b_id == "warehouse" and str(t["zone"]) == "A":
		reputation = clampi(reputation - 3, 0, 100)
	post_ledger_entry(wallet, "build", -cost, "تشييد %s (م1)" % str(bdefs[b_id]["name_ar"]), "Build %s (Lv1)" % str(bdefs[b_id]["name_en"]), x, y, false)
	if b_id == "warehouse":
		_set_smart_note(
			"مخزن أمان احتياطي — قرار يوازن بين الأمان ورأس المال المجمّد.",
			"Buffer yard built — balancing resilience vs tied-up cash.",
			"يخفّض الهالك والنقل 3% ويمتص صدمات الشحن في 2003 و2016 وكورونا 2020.",
			"Cuts freight/waste by 3% and cushions 2003/2016/2020 COVID supply shocks.",
			"في كورونا 2020–2021 احتفظت Toyota بمخزون أمان 2–6 أشهر فنجت أسرع × Ford/GM ركنت 60–70K سيارة منتظرة رقائق.",
			"In 2020–2021, Toyota's 2–6mo buffer beat Ford/GM's zero-buffer JIT crunch (60–70K unfinished vehicles).",
			"jit"
		)
	return {"ok": true, "msg_ar": "بدأ تشييد %s" % str(bdefs[b_id]["name_ar"]), "msg_en": "Started %s" % str(bdefs[b_id]["name_en"])}


func upgrade_tile(x: int, y: int) -> Dictionary:
	var check := can_upgrade_tile(x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var t := get_tile(x, y)
	var b_id := str(t["building"])
	var next_lv := int(check["next_lv"])
	var cost := int(check["cost"])
	var wallet := str(check["wallet"])
	var bdefs: Dictionary = config.get("buildings", {})
	ap -= int(check["ap"])
	if wallet == "personal":
		personal_cash -= cost
	else:
		company_cash -= cost
	t["level"] = next_lv
	t["build_turns_left"] = int(bdefs[b_id]["build_turns"][next_lv - 1])
	stats["upgrades_done"] = int(stats["upgrades_done"]) + 1
	actions_this_turn += 1
	post_ledger_entry(wallet, "upgrade", -cost, "ترقية %s إلى م%d" % [str(bdefs[b_id]["name_ar"]), next_lv], "Upgrade %s to Lv%d" % [str(bdefs[b_id]["name_en"]), next_lv], x, y, false)
	return {"ok": true, "msg_ar": "ترقية %s إلى م%d" % [str(bdefs[b_id]["name_ar"]), next_lv], "msg_en": "Upgraded %s to Lv%d" % [str(bdefs[b_id]["name_en"]), next_lv]}


func rest_action() -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP", "msg_en": "Need 1 AP"}
	if personal_cash < 500:
		return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي", "msg_en": "Low personal cash"}
	ap -= 1
	personal_cash -= 500
	energy = clampi(energy + 24, 0, 100)
	burnout = clampi(burnout - 15, 0, 100)
	stats["rests_taken"] = int(stats["rests_taken"]) + 1
	actions_this_turn += 1
	post_ledger_entry("personal", "wellness", -500, "راحة وتعافٍ شخصي", "Personal rest & recovery", -1, -1, false)
	return {"ok": true, "msg_ar": "استعدت طاقتك (+24) وقلّ الاحتراق (−15).", "msg_en": "Recovered +24 energy, -15 burnout."}


func inject_owner_equity(amount: int = 20000) -> Dictionary:
	if personal_cash < amount:
		return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي", "msg_en": "Low personal cash"}
	personal_cash -= amount
	company_cash += amount
	stats["owner_injected"] = int(stats["owner_injected"]) + amount
	post_ledger_entry("personal", "owner_loan", -amount, "ضخ رأسمال شخصي للشركة (ذمة منفصلة)", "Owner equity injection to corp", -1, -1, false)
	post_ledger_entry("company", "owner_equity", amount, "تمويل مؤسس (حقوق ملكية لا إيراد)", "Founder equity (not revenue)", -1, -1, false)
	return {"ok": true, "msg_ar": "تم ضخ %s من ذمتك للشركة." % fmt_money(amount), "msg_en": "Injected %s from personal wallet." % fmt_money(amount)}


func pay_dividend(amount: int = 15000) -> Dictionary:
	## Check retained_earnings <= 0 FIRST so governance violation is recorded even with high cash!
	if retained_earnings <= 0:
		governance_violations += 1
		_set_smart_note(
			"مخالفة حوكمة: حاولت التوزيع قبل تحقق أرباح محتجزة!",
			"Governance violation: dividend attempted before retained earnings!",
			"سُجّلت مخالفة حوكمة (تؤثر على الترقية للعصر 3 وعلى الرتبة النهائية).",
			"Recorded governance violation (blocks Era 3 & legendary rank).",
			"Enron (ديسمبر 2001) أظهرت خطر فصل الأرباح الدفترية والتوزيعات عن النقد والربح الحقيقي.",
			"Enron (Dec 2, 2001) proved the fatal risk of rewarding paper profits disconnected from real earnings.",
			"agency"
		)
		return {"ok": false, "msg_ar": "مخالفة حوكمة: لا يمكن التوزيع من دفعة مقدمة!", "msg_en": "Governance violation: cannot pay dividends from advances!"}
	if company_cash < 150000:
		return {"ok": false, "msg_ar": "يتطلب كاش شركة 150K فأعلى", "msg_en": "Requires company cash >= 150K"}
	var cap := int(round(retained_earnings * 0.30))
	var amt := mini(amount, cap)
	if amt <= 0:
		return {"ok": false, "msg_ar": "الأرباح القابلة للتوزيع غير كافية", "msg_en": "Insufficient distributable earnings"}
	company_cash -= amt
	personal_cash += amt
	retained_earnings -= amt
	stats["dividends_paid"] = int(stats["dividends_paid"]) + amt
	post_ledger_entry("company", "dividend_out", -amt, "توزيع أرباح قانوني للمؤسس (<=30%)", "Legal founder dividend (<=30%)", -1, -1, false)
	post_ledger_entry("personal", "dividend_in", amt, "أرباح موزعة مستلمة", "Dividend received", -1, -1, false)
	return {"ok": true, "msg_ar": "تم توزيع %s أرباحًا محققة." % fmt_money(amt), "msg_en": "Paid %s legal dividend." % fmt_money(amt)}


func marry_action(accept: bool) -> Dictionary:
	marriage_pending = false
	marriage_offered = true
	if accept:
		var m_cost := int(config.get("marriage_cost", 60000))
		if personal_cash < m_cost:
			return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي (60K)", "msg_en": "Need 60K personal cash"}
		personal_cash -= m_cost
		marital_status = "married"
		burnout = clampi(burnout - 15, 0, 100)
		post_ledger_entry("personal", "marriage", -m_cost, "زواج وتكوين أسرة (مبارك!)", "Marriage & family milestone", -1, -1, false)
		return {"ok": true, "msg_ar": "مبروك الزواج! (−15 احتراق، +3 تعافٍ/ربع)", "msg_en": "Married! (-15 burnout, +3 recovery/Q)"}
	return {"ok": true, "msg_ar": "تم تأجيل قرار الزواج دون عقوبة.", "msg_en": "Deferred marriage with no penalty."}


func _get_tender_def(site_id: String) -> Dictionary:
	for td in config.get("tenders", []):
		if str(td["id"]) == site_id:
			return td
	return {}


func _is_site_busy(site_id: String) -> bool:
	for s in sites:
		if str(s["id"]) == site_id:
			return true
	for pb in pending_bids:
		if str(pb["id"]) == site_id:
			return true
	return false


func _best_sales_bid_bonus() -> float:
	var best := 0.0
	for t in tiles:
		if str(t["building"]) == "sales_office" and int(t.get("build_turns_left", 0)) == 0:
			var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
			var b: float = [0.06, 0.10, 0.14][lv_idx]
			if str(t["zone"]) == "A":
				b += 0.04
			elif str(t["zone"]) == "C":
				b = maxf(0.0, b - 0.03)
			for ot in tiles:
				if str(ot["building"]) == "showroom" and int(ot.get("build_turns_left", 0)) == 0 and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) <= 2:
					b += 0.05
					break
			if b > best:
				best = b
	return best


func _best_warehouse_discount_for(sx: int, sy: int) -> float:
	var best := 0.0
	for t in tiles:
		if str(t["building"]) == "warehouse" and int(t.get("build_turns_left", 0)) == 0:
			var lv := int(t["level"])
			var rng_d := 4 if lv >= 3 else 3
			if manhattan(int(t["x"]), int(t["y"]), sx, sy) <= rng_d:
				var disc: float = [0.03, 0.05, 0.07][clampi(lv - 1, 0, 2)]
				if disc > best:
					best = disc
	return best


func has_any_ready_warehouse() -> bool:
	return get_building_level("warehouse", true) >= 1


func estimate_win_prob(site_id: String, bid_tier: String) -> float:
	var td := _get_tender_def(site_id)
	if td.is_empty():
		return 0.0
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	if strat.is_empty():
		return 0.0
	var base_prob := float(strat.get("base_prob", 0.52))
	var tier := str(td["tier"])
	var tier_fit := -0.10 if (tier == "mega" and era < 3) else 0.0
	var rep_term := clampf((float(reputation) - 55.0) * 0.008, -0.16, 0.20)
	var hq_term: float = [0.0, 0.06, 0.12][clampi(get_hq_level() - 1, 0, 2)]
	var sales_term := _best_sales_bid_bonus()
	var track_term := minf(0.09, float(stats["sites_completed"]) * 0.03)
	var overload_pen := -0.15 if (sites.size() + pending_bids.size()) >= get_max_parallel_sites() else 0.0
	var shock_adj := _current_private_prob_adj() if bool(td.get("is_private", false)) else (0.10 if has_active_shock("covid_2020") and str(td.get("sector", "")) in ["healthcare_smart", "datacenter"] else (0.12 if has_active_shock("ai_infra_2025") and tier == "mega" else 0.0))
	return clampf(base_prob + tier_fit + rep_term + hq_term + sales_term + track_term + overload_pen + shock_adj, 0.08, 0.94)


func get_available_tenders() -> Array:
	var out: Array = []
	for td in config.get("tenders", []):
		var id := str(td["id"])
		var cd := int(tender_cooldowns.get(id, 0))
		var min_era := int(td.get("min_era", 1))
		var min_rep := int(td.get("min_rep", 0))
		var busy := _is_site_busy(id)
		var locked := (era < min_era or reputation < min_rep)
		out.append({
			"def": td,
			"id": id,
			"busy": busy,
			"cooldown": cd,
			"locked": locked,
			"min_era": min_era,
			"min_rep": min_rep
		})
	return out


func submit_bid(site_id: String, bid_tier: String = "balanced") -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var td := _get_tender_def(site_id)
	if td.is_empty():
		return {"ok": false, "msg_ar": "مناقصة غير موجودة", "msg_en": "Tender not found"}
	if _is_site_busy(site_id):
		return {"ok": false, "msg_ar": "لديك عطاء أو عقد نشط على هذا الموقع", "msg_en": "Already active/pending"}
	if int(tender_cooldowns.get(site_id, 0)) > 0:
		return {"ok": false, "msg_ar": "الموقع قيد إعادة الطرح الربع القادم", "msg_en": "Re-tendering next quarter"}
	if era < int(td.get("min_era", 1)) or reputation < int(td.get("min_rep", 0)):
		return {"ok": false, "msg_ar": "يتطلب العصر %d وسمعة %d فأعلى" % [int(td["min_era"]), int(td["min_rep"])], "msg_en": "Requires Era %d & Rep >= %d" % [int(td["min_era"]), int(td["min_rep"])]}
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	if strat.is_empty():
		return {"ok": false, "msg_ar": "استراتيجية غير معروفة", "msg_en": "Invalid strategy"}
	if era < int(strat.get("min_era", 1)) and reputation < int(strat.get("min_rep", 0)):
		return {"ok": false, "msg_ar": "التسعير المتميز يتطلب العصر 2 أو سمعة 60 فأعلى", "msg_en": "Premium bid requires Era 2 or Rep >= 60"}
	if (sites.size() + pending_bids.size()) >= get_max_parallel_sites() + 1:
		return {"ok": false, "msg_ar": "وصلت للحد الأقصى للقدرة (+1 توسع مفرط)", "msg_en": "At max capacity (+1 overtrade cap)"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP لتقديم العطاء", "msg_en": "Need 1 AP to bid"}

	var v_ref := int(td["v_ref"])
	var v_bid := int(round(float(v_ref) * float(strat["mult"]) / 100.0)) * 100
	var bid_bond := int(round(float(v_bid) * float(td["bid_bond_rate"])))
	var prep_cost := int(td.get("bid_prep_cost", 0))
	if company_cash < bid_bond + prep_cost:
		return {"ok": false, "msg_ar": "الكاش لا يكفي للضمان الابتدائي وتجهيز العطاء", "msg_en": "Not enough cash for Bid Bond + prep"}

	ap -= 1
	company_cash -= bid_bond
	lg_restricted_cash += bid_bond
	if prep_cost > 0:
		company_cash -= prep_cost
		post_ledger_entry("company", "bid_prep", -prep_cost, "تكلفة دراسة عطاء " + site_id, "Bid study cost " + site_id, int(td["x"]), int(td["y"]), true)
	post_ledger_entry("company", "bid_bond", -bid_bond, "قفل خطاب ضمان ابتدائي " + site_id, "Lock Bid Bond " + site_id, int(td["x"]), int(td["y"]), false)

	var wp := estimate_win_prob(site_id, bid_tier)
	pending_bids.append({
		"id": site_id,
		"bid_tier": bid_tier,
		"v_bid": v_bid,
		"v_ref": v_ref,
		"bid_bond": bid_bond,
		"prep_cost": prep_cost,
		"win_prob": wp
	})
	stats["bids_submitted"] = int(stats["bids_submitted"]) + 1
	actions_this_turn += 1

	if bid_tier == "competitive":
		_set_smart_note(
			"قدّمت سعرًا تنافسيًا منخفض الهامش (~12%) — فرصة فوز عالية لكن خطر «لعنة الفائز»!",
			"Competitive low-margin bid (~12%) — high win odds, Winner's Curse risk!",
			"أي قفزة خامات (+18% إلى +25%) قد تحوّل هذا العقد إلى خسارة صافية.",
			"Any material surge (+18–25%) can flip a thin fixed-price bid negative.",
			"شركة Carillion البريطانية (يناير 2018) صُفّيت إجباريًا بسبب مناقصات ثابتة السعر بهوامش ضيقة وديون متراكمة.",
			"Carillion plc UK (Jan 15, 2018) collapsed from thin-margin fixed-price public contracts and debt.",
			"gametheory"
		)
	elif (sites.size() + pending_bids.size()) > get_max_parallel_sites():
		_set_smart_note(
			"تحذير: تجاوزت سعة المقر — خطر الإفراط في التوسع فوق السيولة!",
			"Warning: exceeding HQ capacity — Overtrading risk!",
			"إن فزت بالعطاء دون سيولة كافية ستدفع +12% تكاليف وتباطؤ +8 احتراق.",
			"Winning without buffer triggers +12% expedite cost, slowdown & +8 burnout.",
			"كثير من شركات المقاولات تنهار وقت النمو السريع (Overtrading) لأن النقد يُستنزف قبل المستخلصات.",
			"Contractors often fail during rapid growth (Overtrading) as cash drains ahead of IPC collections.",
			"wc"
		)
	return {"ok": true, "msg_ar": "تم تقديم العطاء على %s (%s) — %d%% فوز" % [site_id, str(strat["name_ar"]), int(round(wp * 100))], "msg_en": "Bid submitted on %s (%s) — %d%% odds" % [site_id, str(strat["name_en"]), int(round(wp * 100))]}


func _create_site_from_award(bid: Dictionary) -> Dictionary:
	var site_id := str(bid["id"])
	var td := _get_tender_def(site_id)
	var v_bid := int(bid["v_bid"])
	var v_ref := int(bid["v_ref"])
	var direct_cost_total := int(round(float(v_ref) * 0.81))
	var mob := int(round(float(direct_cost_total) * float(td.get("mob_ratio", 0.10))))
	var adv := int(round(float(v_bid) * 0.15))
	var total_ret := int(round(float(v_bid) * 0.10))
	var ipc_n := int(td.get("ipc_count", 2))
	var gross_per_ipc := int(floor(float(v_bid) / float(ipc_n)))
	var adv_deduct_per := int(floor(float(adv) / float(ipc_n)))
	var ret_deduct_per := int(floor(float(total_ret) / float(ipc_n)))

	var thresholds: Array = []
	for i in range(ipc_n):
		thresholds.append(int(round(100.0 * float(i + 1) / float(ipc_n))))
	thresholds[ipc_n - 1] = 100

	var total_lg := int(round(float(v_bid) * float(td.get("lg_rate", 0.08))))
	var bid_bond := int(bid["bid_bond"])
	var lg_delta := maxi(0, total_lg - bid_bond)
	# Apply cashflow opening entries: Advance is LIABILITY (no profit), Mob is EXPENSE (profit impact), LG is restricted asset swap
	company_cash += adv
	post_ledger_entry("company", "advance", adv, "دفعة مقدمة 15%% %s (التزام تعاقدي)" % site_id, "15%% Advance %s (contract liability)" % site_id, int(td["x"]), int(td["y"]), false)
	company_cash -= mob
	post_ledger_entry("company", "mobilization", -mob, "تعبئة موقع %s (ضمن التكلفة)" % site_id, "Mobilization %s (in direct cost)" % site_id, int(td["x"]), int(td["y"]), true)
	if lg_delta > 0:
		company_cash -= lg_delta
		lg_restricted_cash += lg_delta
		post_ledger_entry("company", "lg_lock", -lg_delta, "استكمال غطاء LG 8%% (مقابل 20%% اسمية) %s" % site_id, "Top up 8%% LG cash margin (20%% face) %s" % site_id, int(td["x"]), int(td["y"]), false)

	var cycle := int(tender_cycles.get(site_id, 0)) + 1
	tender_cycles[site_id] = cycle
	var dur_q := int(td.get("duration_q", 2))
	var rem_cost := maxi(0, direct_cost_total - mob)

	return {
		"id": site_id,
		"cycle": cycle,
		"name_ar": str(td["name_ar"]),
		"name_en": str(td["name_en"]),
		"tier": str(td["tier"]),
		"is_private": bool(td.get("is_private", false)),
		"x": int(td["x"]),
		"y": int(td["y"]),
		"bid_tier": str(bid["bid_tier"]),
		"contract_value": v_bid,
		"direct_cost_total": direct_cost_total,
		"direct_cost_remaining": rem_cost,
		"weekly_cost_base": int(round(float(rem_cost) / float(dur_q))),
		"advance_received": adv,
		"advance_deducted": 0,
		"advance_deduct_per": adv_deduct_per,
		"total_retention": total_ret,
		"retention_booked": 0,
		"ret_deduct_per": ret_deduct_per,
		"ipc_gross_per": gross_per_ipc,
		"ipc_gross_booked": 0,
		"ipc_count": ipc_n,
		"ipcs_issued": 0,
		"ipc_thresholds": thresholds,
		"lg_locked": bid_bond + lg_delta,
		"duration_q": dur_q,
		"turns_active": 0,
		"progress": 0,
		"vo_value": 0,
		"status": "active",
		"ld_total": 0
	}


func _issue_site_ipc(s: Dictionary, collect_delay: int, candidates: Array) -> void:
	var idx := int(s["ipcs_issued"]) + 1
	var is_last := (idx == int(s["ipc_count"]))
	# Exact rounding reconciliation on final IPC -> Guarantee: Adv + sum(NetIPC) + Ret == V_bid AND sum(RE) == V_bid - C
	var gross_amt: int = (int(s["contract_value"]) - int(s["ipc_gross_booked"])) if is_last else int(s["ipc_gross_per"])
	var adv_cut: int = (int(s["advance_received"]) - int(s["advance_deducted"])) if is_last else int(s["advance_deduct_per"])
	var ret_cut: int = (int(s["total_retention"]) - int(s["retention_booked"])) if is_last else int(s["ret_deduct_per"])
	var net_cash_ipc := gross_amt - adv_cut - ret_cut

	s["ipcs_issued"] = idx
	s["ipc_gross_booked"] = int(s["ipc_gross_booked"]) + gross_amt
	s["advance_deducted"] = int(s["advance_deducted"]) + adv_cut
	s["retention_booked"] = int(s["retention_booked"]) + ret_cut

	# Accrual revenue recognition: gross IPC enters retained_earnings immediately!
	retained_earnings += gross_amt
	post_ledger_entry("company", "ipc_accrual", gross_amt, "إيراد مستخلص معتمد IPC #%d (%s)" % [idx, str(s["id"])], "Certified IPC #%d revenue (%s)" % [idx, str(s["id"])], int(s["x"]), int(s["y"]), false)

	var eff_delay := collect_delay
	if bool(s.get("is_private", false)) and has_active_shock("regional_slowdown_2011"):
		eff_delay = mini(2, eff_delay + 1)

	var due_turn := turn_index + eff_delay
	receivables.append({
		"kind": "ipc_cash",
		"label_ar": "تحصيل مستخلص #%d (%s)" % [idx, str(s["id"])],
		"label_en": "IPC #%d Cash (%s)" % [idx, str(s["id"])],
		"amount": net_cash_ipc,
		"due_turn": due_turn,
		"x": int(s["x"]),
		"y": int(s["y"])
	})
	candidates.append({
		"prio": 78, "sev": "good",
		"tag_ar": "مستخلص جاري", "tag_en": "IPC Issued",
		"text_ar": "صدر IPC #%d لـ %s (%s) — يُحصَّل %s." % [idx, str(s["id"]), fmt_money(net_cash_ipc), ("هذا الربع" if eff_delay == 0 else "بعد %d ربع" % eff_delay)],
		"text_en": "IPC #%d for %s (%s) — cash in %dQ." % [idx, str(s["id"]), fmt_money(net_cash_ipc), eff_delay],
		"theory_id": "accrual"
	})


func inspect_site_action(site_id: String = "") -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if sites.is_empty():
		return {"ok": false, "msg_ar": "لا توجد مشاريع نشطة", "msg_en": "No active sites"}
	var target: Dictionary = sites[0]
	if site_id != "":
		for s in sites:
			if str(s["id"]) == site_id:
				target = s
				break
	var ap_cost := 1
	if manhattan(6, 6, int(target["x"]), int(target["y"])) <= 2:
		ap_cost = 0
	if ap < ap_cost:
		return {"ok": false, "msg_ar": "تحتاج %d AP" % ap_cost, "msg_en": "Need %d AP" % ap_cost}
	ap -= ap_cost
	energy = clampi(energy - 10, 0, 100)
	target["progress"] = clampi(int(target["progress"]) + 12, 0, 100)
	reputation = clampi(reputation + 1, 0, 100)
	actions_this_turn += 1
	return {"ok": true, "msg_ar": "تفقدت %s: +12%% إنجاز و+1 سمعة." % str(target["id"]), "msg_en": "Inspected %s: +12%% progress, +1 rep." % str(target["id"])}


func resolve_vo_decision(accept: bool) -> Dictionary:
	if vo_pending.is_empty():
		return {"ok": false, "msg_ar": "لا يوجد أمر تغيير", "msg_en": "No pending VO"}
	var target_id := str(vo_pending.get("site_id", ""))
	var vo_val := int(vo_pending.get("value", 40000))
	var found: Dictionary = {}
	for s in sites:
		if str(s["id"]) == target_id:
			found = s
			break
	vo_pending.clear()
	if found.is_empty():
		return {"ok": false, "msg_ar": "تم تسليم الموقع بالفعل", "msg_en": "Site already delivered"}
	if accept:
		var vo_cost := int(round(float(vo_val) * 0.58))
		found["vo_value"] = int(found["vo_value"]) + vo_val
		# Immediate accrual profit margin booking on VO upon acceptance & execution
		company_cash -= vo_cost
		post_ledger_entry("company", "vo_cost", -vo_cost, "تكلفة أمر تغيير VO (%s)" % target_id, "VO cost (%s)" % target_id, int(found["x"]), int(found["y"]), true)
		retained_earnings += vo_val
		receivables.append({
			"kind": "ipc_cash",
			"label_ar": "تحصيل أمر تغيير VO (%s)" % target_id,
			"label_en": "VO Receipt (%s)" % target_id,
			"amount": vo_val,
			"due_turn": turn_index + get_collect_delay() + 1,
			"x": int(found["x"]),
			"y": int(found["y"])
		})
		reputation = clampi(reputation + 3, 0, 100)
		return {"ok": true, "msg_ar": "تم اعتماد أمر التغيير (+%s)." % fmt_money(vo_val), "msg_en": "VO approved (+%s)." % fmt_money(vo_val)}
	reputation = clampi(reputation - 2, 0, 100)
	return {"ok": true, "msg_ar": "تم رفض أمر التغيير.", "msg_en": "VO declined."}


func get_era_requirements(target_era: int) -> Array:
	var cfg: Dictionary = config.get("eras", {}).get(str(target_era), {})
	var reqs: Array = []
	var eq := compute_net_equity()
	if target_era == 2:
		reqs.append({"label_ar": "تطوير المقر إلى م2 (مكتمل)", "label_en": "HQ upgraded to Lv2 (ready)", "cur": get_hq_level() if is_hq_ready() else 1, "goal": 2, "ok": get_hq_level() >= 2 and is_hq_ready()})
		reqs.append({"label_ar": "تسليم مشروع واحد على الأقل", "label_en": "Deliver >= 1 project", "cur": int(stats["sites_completed"]), "goal": int(cfg.get("req_sites", 1)), "ok": int(stats["sites_completed"]) >= int(cfg.get("req_sites", 1))})
		reqs.append({"label_ar": "السمعة %d فأعلى" % int(cfg.get("req_rep", 60)), "label_en": "Reputation >= %d" % int(cfg.get("req_rep", 60)), "cur": reputation, "goal": int(cfg.get("req_rep", 60)), "ok": reputation >= int(cfg.get("req_rep", 60))})
		reqs.append({"label_ar": "صافي الحقوق %s فأعلى" % fmt_money(int(cfg.get("req_equity", 300000))), "label_en": "Net Equity >= %s" % fmt_money(int(cfg.get("req_equity", 300000))), "cur": eq, "goal": int(cfg.get("req_equity", 300000)), "ok": eq >= int(cfg.get("req_equity", 300000))})
		reqs.append({"label_ar": "كاش الشركة %s فأعلى" % fmt_money(int(cfg.get("req_cash", 80000))), "label_en": "Corp Cash >= %s" % fmt_money(int(cfg.get("req_cash", 80000))), "cur": company_cash, "goal": int(cfg.get("req_cash", 80000)), "ok": company_cash >= int(cfg.get("req_cash", 80000))})
	elif target_era == 3:
		reqs.append({"label_ar": "تطوير المقر إلى م3 (مكتمل)", "label_en": "HQ upgraded to Lv3 (ready)", "cur": get_hq_level() if is_hq_ready() else mini(2, get_hq_level()), "goal": 3, "ok": get_hq_level() >= 3 and is_hq_ready()})
		reqs.append({"label_ar": "تسليم 4 مشاريع على الأقل", "label_en": "Deliver >= 4 projects", "cur": int(stats["sites_completed"]), "goal": int(cfg.get("req_sites", 4)), "ok": int(stats["sites_completed"]) >= int(cfg.get("req_sites", 4))})
		reqs.append({"label_ar": "تكامل: مخزن م2 + مبيعات م1 + معرض م1", "label_en": "Synergy: Yard Lv2 + Sales Lv1 + O&M Lv1", "cur": 1 if has_synergy_complete() else 0, "goal": 1, "ok": has_synergy_complete()})
		reqs.append({"label_ar": "السمعة %d فأعلى" % int(cfg.get("req_rep", 72)), "label_en": "Reputation >= %d" % int(cfg.get("req_rep", 72)), "cur": reputation, "goal": int(cfg.get("req_rep", 72)), "ok": reputation >= int(cfg.get("req_rep", 72))})
		reqs.append({"label_ar": "صافي الحقوق %s فأعلى" % fmt_money(int(cfg.get("req_equity", 850000))), "label_en": "Net Equity >= %s" % fmt_money(int(cfg.get("req_equity", 850000))), "cur": eq, "goal": int(cfg.get("req_equity", 850000)), "ok": eq >= int(cfg.get("req_equity", 850000))})
		reqs.append({"label_ar": "صفر مخالفات حوكمة وربع احتراق واحد كحد أقصى", "label_en": "0 gov violations & <=1 burnout Q", "cur": 1 if (governance_violations == 0 and burnout_turns <= 1) else 0, "goal": 1, "ok": governance_violations == 0 and burnout_turns <= 1})
	return reqs


func can_advance_era() -> bool:
	if era >= 3 or game_over:
		return false
	for r in get_era_requirements(era + 1):
		if not bool(r["ok"]):
			return false
	return true


func advance_era() -> Dictionary:
	if not can_advance_era():
		return {"ok": false, "msg_ar": "أكمل شروط العصر التالي أولًا", "msg_en": "Complete next era requirements first"}
	era += 1
	last_era_banner = era
	reputation = clampi(reputation + (5 if era == 2 else 6), 0, 100)
	_set_smart_note(
		"مبروك الانتقال إلى العصر %d!" % era,
		"Welcome to Era %d!" % era,
		"فُتحت لك سعة مشاريع أكبر وتحصيل أسرع ومباني ترقية أعلى." if era == 2 else "فُتحت لك المشاريع العملاقة (S4/S5) وتصريح الواجهة المائية A+ وبرج المقر م3!",
		"Unlocked 2 parallel sites, O&M Showroom & faster collections." if era == 2 else "Unlocked Mega tenders (S4/S5), Tier 4 Waterfront & HQ Tower!",
		"النمو المؤسسي يعتمد على التفويض والهياكل التنظيمية لا على مجهود المؤسس وحده.",
		"Scaling a company requires delegation and organizational systems, not solo founder hustle.",
		"delegation" if era == 2 else "succession"
	)
	return {"ok": true, "era": era, "msg_ar": "انتقلت إلى العصر %d!" % era, "msg_en": "Advanced to Era %d!" % era}


func end_week() -> Dictionary:
	return end_quarter()


func end_quarter() -> Dictionary:
	if game_over:
		return {"ok": false, "report": []}

	var candidates: Array = []
	var start_cash := company_cash
	var bdefs: Dictionary = config.get("buildings", {})
	var hq_lv := get_hq_level()
	last_era_banner = 0

	# 1. Tick historical shocks schedule & emit early 1Q warning signals
	var prev_active_ids: Dictionary = {}
	for ps in active_shocks:
		if ps.has("id"):
			prev_active_ids[str(ps["id"])] = ps
	active_shocks = []
	upcoming_shock_signal = {}

	for sc in shocks_schedule:
		var st := int(sc["start_turn"])
		var en := int(sc["end_turn"])
		var sdef: Dictionary = sc["def"]
		var sid := str(sc["id"])
		if turn_index == st - 1:
			upcoming_shock_signal = sdef
			candidates.append({
				"prio": 88, "sev": "warn",
				"tag_ar": "إشارة سوق", "tag_en": "Market Signal",
				"text_ar": str(sdef["signal_ar"]),
				"text_en": str(sdef["signal_en"]),
				"theory_id": str(sdef["theory_id"])
			})
		if turn_index >= st and turn_index <= en:
			active_shocks.append(sdef)
			if not shocks_seen.has(sid):
				shocks_seen[sid] = sdef
				candidates.append({
					"prio": 96, "sev": "bad" if sid != "ai_infra_2025" else "good",
					"tag_ar": str(sdef["title_ar"]), "tag_en": str(sdef["title_en"]),
					"text_ar": str(sdef["impact_ar"]), "text_en": str(sdef["impact_en"]),
					"theory_id": str(sdef["theory_id"])
				})
				_set_smart_note(
					str(sdef["title_ar"]), str(sdef["title_en"]),
					str(sdef["impact_ar"]), str(sdef["impact_en"]),
					str(sdef["case_ar"]), str(sdef["case_en"]),
					str(sdef["theory_id"])
				)
		elif turn_index == en + 1 and prev_active_ids.has(sid) and company_cash >= -25000:
			shocks_survived[sid] = true

	# 2. Tick construction / upgrades & tender cooldowns
	for t in tiles:
		if int(t.get("build_turns_left", 0)) > 0:
			t["build_turns_left"] = int(t["build_turns_left"]) - 1
			if int(t["build_turns_left"]) == 0 and str(t["building"]) != "":
				var bdef: Dictionary = bdefs[str(t["building"])]
				candidates.append({
					"prio": 70, "sev": "good",
					"tag_ar": "اكتمال بناء", "tag_en": "Build Ready",
					"text_ar": "أصبح %s (م%d) جاهزًا." % [str(bdef["name_ar"]), int(t["level"])],
					"text_en": "%s (Lv%d) is ready." % [str(bdef["name_en"]), int(t["level"])],
					"theory_id": str(bdef.get("theory_id", "npv"))
				})
	for sid in tender_cooldowns.keys():
		var nv := int(tender_cooldowns[sid]) - 1
		if nv <= 0:
			tender_cooldowns.erase(sid)
		else:
			tender_cooldowns[sid] = nv

	# 3. Resolve submitted pending bids
	var resolved_bids := pending_bids.duplicate(true)
	pending_bids.clear()
	for bid in resolved_bids:
		var sid := str(bid["id"])
		var bb := int(bid["bid_bond"])
		var won := rng.randf() < float(bid["win_prob"])
		if won:
			stats["bids_won"] = int(stats["bids_won"]) + 1
			var new_site := _create_site_from_award(bid)
			sites.append(new_site)
			candidates.append({
				"prio": 86, "sev": "good",
				"tag_ar": "فوز بمناقصة", "tag_en": "Contract Won",
				"text_ar": "فزت بعقد %s (%s) — بدأت التعبئة." % [sid, fmt_money(int(bid["v_bid"]))],
				"text_en": "Won %s (%s) — mobilization started." % [sid, fmt_money(int(bid["v_bid"]))],
				"theory_id": "gametheory"
			})
		else:
			stats["bids_lost"] = int(stats["bids_lost"]) + 1
			lg_restricted_cash = maxi(0, lg_restricted_cash - bb)
			company_cash += bb
			tender_cooldowns[sid] = 1
			post_ledger_entry("company", "bid_bond_back", bb, "رد خطاب ضمان ابتدائي %s (خسارة العطاء)" % sid, "Bid Bond refunded %s (lost)" % sid, -1, -1, false)
			candidates.append({
				"prio": 72, "sev": "neutral",
				"tag_ar": "لم يُرسَ العطاء", "tag_en": "Bid Lost",
				"text_ar": "خسرت مناقصة %s ورُدَّ الضمان الابتدائي (%s)." % [sid, fmt_money(bb)],
				"text_en": "Lost %s; Bid Bond refunded (%s)." % [sid, fmt_money(bb)],
				"theory_id": "sunkcost"
			})

	# 4. Fixed OpEx, Showroom SLA net, Sales Office quick orders, Utilization-tied HQ retainer
	var total_opex := 0
	var showroom_income := 0
	var sales_income := 0
	var apt_recovery := 5
	var noise_burnout := 0
	var unbuilt_basis := 0

	for t in tiles:
		if str(t["owner"]) != "player":
			continue
		var b_id := str(t["building"])
		if b_id == "":
			unbuilt_basis += int(t.get("purchase_price", 0))
			continue
		if not bdefs.has(b_id):
			continue
		var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
		var op := int(bdefs[b_id]["opex"][lv_idx])
		if b_id == "apartment":
			apt_recovery = int(bdefs["apartment"]["burnout_recovery"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				apt_recovery += 3
			continue
		if b_id == "warehouse" and str(t["zone"]) == "A":
			op = int(round(op * 1.25))
		if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") >= 2:
			op = int(round(op * 1.15))
		total_opex += op

		if b_id == "showroom" and int(t.get("build_turns_left", 0)) == 0:
			var net_sla := float(bdefs["showroom"]["sla_quarterly_net"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") == 1:
				net_sla *= 1.08
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				net_sla *= 1.06
			showroom_income += int(round(net_sla))

		if b_id == "sales_office" and int(t.get("build_turns_left", 0)) == 0:
			var qs := float(bdefs["sales_office"]["quick_orders_q"][lv_idx])
			if str(t["zone"]) == "A":
				qs *= 1.15
			elif str(t["zone"]) == "C":
				qs *= 0.90
			for ot in tiles:
				if str(ot["building"]) == "showroom" and int(ot.get("build_turns_left", 0)) == 0 and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) <= 2:
					qs *= 1.10
					break
			sales_income += int(round(qs))

		if b_id == "warehouse":
			for ot in tiles:
				if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) == 1:
					noise_burnout += 3
					break

	# Higher LG/financing fees during 2022-2024 inflation/rate shock + real overdraft interest when cash < 0
	var lg_fee := 0
	if has_active_shock("inflation_rates_2022") and lg_restricted_cash > 0:
		lg_fee = int(round(float(lg_restricted_cash) * 0.03))
		company_cash -= lg_fee
		post_ledger_entry("company", "lg_fee", -lg_fee, "عمولة ورسوم ضمانات مرتفعة (2022–2024)", "High LG financing fee (2022-2024)", -1, -1, true)
	if company_cash < 0:
		var od_rate := 0.06 if has_active_shock("inflation_rates_2022") else 0.04
		var od_int := int(round(float(-company_cash) * od_rate))
		company_cash -= od_int
		post_ledger_entry("company", "overdraft_int", -od_int, "فائدة سحب على المكشوف (عجز سيولة مؤقت)", "Overdraft interest (short-term cash dip)", -1, -1, true)

	company_cash -= total_opex
	post_ledger_entry("company", "opex", -total_opex, "مصروفات تشغيل ربع سنوية", "Quarterly OpEx", -1, -1, true)
	if showroom_income > 0:
		company_cash += showroom_income
		post_ledger_entry("company", "sla_income", showroom_income, "صافي عقود صيانة SLA", "Net O&M SLA revenue", -1, -1, true)
	if sales_income > 0:
		company_cash += sales_income
		post_ledger_entry("company", "sales_orders", sales_income, "أعمال إضافية وتشطيبات سريعة", "Quick-turn sales orders", -1, -1, true)

	# Utilization-tied HQ retainer (0 when idle!)
	var hq_retainer := 0
	if is_hq_ready() and hq_lv >= 2:
		if hq_lv == 2:
			hq_retainer = mini(4000, sites.size() * 1500 + delivered_sla_clients * 500)
		else:
			hq_retainer = mini(7500, sites.size() * 2500 + delivered_sla_clients * 800)
		if hq_retainer > 0:
			company_cash += hq_retainer
			post_ledger_entry("company", "hq_consulting", hq_retainer, "عائد إشراف مشاريع نشطة (مقر م%d)" % hq_lv, "Active-project consulting (HQ Lv%d)" % hq_lv, 6, 6, true)

	var sal := get_ceo_salary()
	var liv := get_personal_living()
	company_cash -= sal
	personal_cash += sal
	post_ledger_entry("company", "ceo_salary", -sal, "راتب المدير التنفيذي (ربع سنوي)", "CEO quarterly salary", -1, -1, true)
	post_ledger_entry("personal", "ceo_salary", sal, "استلام الراتب من الشركة", "Salary from company", -1, -1, false)
	personal_cash -= liv
	post_ledger_entry("personal", "living", -liv, "معيشة وسكن ربع سنوي", "Quarterly living expenses", -1, -1, false)

	# Unbuilt land holding fee (2%/Q on historical purchase_price!)
	if unbuilt_basis > 0:
		var fee_rate := float(config.get("holding_fee_rate_quarter", 0.02))
		if has_active_shock("inflation_rates_2022"):
			fee_rate *= 1.5
		var hfee := int(round(float(unbuilt_basis) * fee_rate))
		company_cash -= hfee
		unbuilt_holding_fee_total += hfee
		post_ledger_entry("company", "holding_fee", -hfee, "رسوم حيازة أراضٍ غير مبنية", "Unbuilt land holding fee", -1, -1, true)

	# 5. Evaluate Overtrading & Site Neglect
	var total_direct_next := 0
	for s in sites:
		total_direct_next += mini(int(s["direct_cost_remaining"]), int(s["weekly_cost_base"]))
	overtrading_active = (sites.size() > get_max_parallel_sites()) or (sites.size() >= 2 and company_cash < total_direct_next)
	if overtrading_active:
		stats["overtrade_turns"] = int(stats["overtrade_turns"]) + 1
		candidates.append({
			"prio": 92, "sev": "bad",
			"tag_ar": "إفراط بالتوسع!", "tag_en": "Overtrading!",
			"text_ar": "تجاوز السعة أو ضعف السيولة: +12% تكلفة وبطء إنجاز واحتراق.",
			"text_en": "Capacity/cash crunch: +12% cost, slowdown & burnout.",
			"theory_id": "wc"
		})

	var site_neglected := (not sites.is_empty() and hq_lv == 1 and actions_this_turn == 0)
	if site_neglected:
		neglected_turns += 1
		reputation = clampi(reputation - 4, 0, 100)
	elif hq_lv >= 2:
		neglected_turns = 0
	elif actions_this_turn > 0:
		neglected_turns = maxi(0, neglected_turns - 1)

	# 6. Advance active contracting sites (duration-scaled + while IPC catch-up + shock effects!)
	var collect_delay := get_collect_delay()
	var shock_cost_m := _current_shock_cost_mul()
	var shock_prog_m := _current_shock_progress_mul()
	var covid_active := has_active_shock("covid_2020")
	var still_active: Array = []

	for s in sites:
		s["turns_active"] = int(s["turns_active"]) + 1
		var wh_disc := _best_warehouse_discount_for(int(s["x"]), int(s["y"]))
		# Warehouse buffer stock cushions 2003 / 2016 / 2020 COVID supply-chain spikes!
		var eff_shock_cost := shock_cost_m
		if eff_shock_cost > 1.0 and has_any_ready_warehouse():
			eff_shock_cost = 1.0 + (eff_shock_cost - 1.0) * 0.35
		var over_mul := 1.12 if overtrading_active else 1.0
		var q_cost_planned := mini(int(s["direct_cost_remaining"]), int(s["weekly_cost_base"]))
		var q_cost_actual := int(round(float(q_cost_planned) * (1.0 - wh_disc) * eff_shock_cost * over_mul))
		if q_cost_planned > 0:
			s["direct_cost_remaining"] = int(s["direct_cost_remaining"]) - q_cost_planned
			company_cash -= q_cost_actual
			post_ledger_entry("company", "site_cost", -q_cost_actual, "تكلفة تنفيذ %s" % str(s["id"]), "Execution cost %s" % str(s["id"]), int(s["x"]), int(s["y"]), true)

		var base_step := int(ceil(100.0 / float(maxi(1, int(s["duration_q"])))))
		var eff_prog_m := shock_prog_m
		if covid_active and hq_lv >= 2:
			eff_prog_m = maxf(eff_prog_m, 0.90) # Delegated HQ Lv2+ mitigates COVID site slowdown
		if overtrading_active:
			eff_prog_m *= 0.60
		if site_neglected:
			eff_prog_m *= 0.40
		var step := maxi(8, int(round(float(base_step) * eff_prog_m)))
		s["progress"] = clampi(int(s["progress"]) + step, 0, 100)

		# Overdue LD penalty (compressed 3%/Q capped 10%)
		if int(s["turns_active"]) >= int(s["duration_q"]) + 2 and int(s["progress"]) < 100:
			var ld_cap := int(round(float(s["contract_value"]) * 0.10))
			if int(s["ld_total"]) < ld_cap:
				var ld := mini(ld_cap - int(s["ld_total"]), int(round(float(s["contract_value"]) * 0.03)))
				s["ld_total"] = int(s["ld_total"]) + ld
				company_cash -= ld
				stats["ld_paid"] = int(stats["ld_paid"]) + ld
				reputation = clampi(reputation - 5, 0, 100)
				post_ledger_entry("company", "ld_penalty", -ld, "غرامة تأخير تعاقدية %s" % str(s["id"]), "Liquidated damages %s" % str(s["id"]), int(s["x"]), int(s["y"]), true)

		# While-loop IPC catch-up (NO permanently skipped IPCs!)
		var ths: Array = s["ipc_thresholds"]
		while int(s["ipcs_issued"]) < ths.size() and int(s["progress"]) >= int(ths[int(s["ipcs_issued"])]):
			if site_neglected and int(s["ipcs_issued"]) < ths.size():
				break
			_issue_site_ipc(s, collect_delay, candidates)

		# Trigger VO on medium/mega sites once
		var sid := str(s["id"])
		if vo_pending.is_empty() and not vo_triggered_sites.has(sid) and str(s["tier"]) != "small" and int(s["turns_active"]) == 2 and rng.randf() < 0.35:
			vo_triggered_sites[sid] = true
			var vo_val := int(round(float(s["contract_value"]) * 0.12 / 1000.0)) * 1000
			vo_pending = {"site_id": sid, "value": vo_val}
			candidates.append({
				"prio": 84, "sev": "warn",
				"tag_ar": "أمر تغيير VO", "tag_en": "Variation Order",
				"text_ar": "طلب العميل تعديلًا على %s بقيمة %s." % [sid, fmt_money(vo_val)],
				"text_en": "Client requested VO on %s worth %s." % [sid, fmt_money(vo_val)],
				"theory_id": "toc"
			})

		# Check handover completion (all IPCs issued & progress == 100)
		if int(s["progress"]) >= 100 and int(s["ipcs_issued"]) >= ths.size():
			# Close out any remaining direct cost BEFORE releasing LG
			var rem_c := int(s["direct_cost_remaining"])
			if rem_c > 0:
				s["direct_cost_remaining"] = 0
				company_cash -= rem_c
				post_ledger_entry("company", "site_closeout", -rem_c, "إغلاق تكلفة ختامية %s" % sid, "Final closeout cost %s" % sid, int(s["x"]), int(s["y"]), true)
			var lg_back := int(s["lg_locked"])
			if lg_back > 0:
				lg_restricted_cash = maxi(0, lg_restricted_cash - lg_back)
				company_cash += lg_back
				post_ledger_entry("company", "lg_release", lg_back, "فك غطاء LG عند الاستلام الابتدائي %s" % sid, "LG released at handover %s" % sid, int(s["x"]), int(s["y"]), false)
			var ret1 := int(floor(float(s["total_retention"]) * 0.5))
			var ret2 := int(s["total_retention"]) - ret1
			receivables.append({"kind": "retention", "label_ar": "رد محتجز 1 (%s)" % sid, "label_en": "Retention 1 (%s)" % sid, "amount": ret1, "due_turn": turn_index + 1, "x": int(s["x"]), "y": int(s["y"])})
			receivables.append({"kind": "retention", "label_ar": "رد محتجز 2 DLP (%s)" % sid, "label_en": "Retention 2 DLP (%s)" % sid, "amount": ret2, "due_turn": turn_index + 2, "x": int(s["x"]), "y": int(s["y"])})
			stats["sites_completed"] = int(stats["sites_completed"]) + 1
			if str(s["tier"]) == "mega":
				stats["mega_completed"] = int(stats["mega_completed"]) + 1
			delivered_sla_clients += 1
			reputation = clampi(reputation + (6 if str(s["tier"]) == "mega" else 4), 0, 100)
			tender_cooldowns[sid] = 1
			delivered_sites.push_front({"id": sid, "year": get_year(), "q": get_quarter(), "value": int(s["contract_value"])})
			if delivered_sites.size() > 20:
				delivered_sites.resize(20)
			candidates.append({
				"prio": 90, "sev": "good",
				"tag_ar": "تسليم مشروع", "tag_en": "Project Delivered",
				"text_ar": "سُلّم %s وفُكّ LG (%s)!" % [sid, fmt_money(lg_back)],
				"text_en": "Delivered %s; LG released (%s)!" % [sid, fmt_money(lg_back)],
				"theory_id": "ccc"
			})
		else:
			still_active.append(s)
	sites = still_active

	# 7. Settle maturing cash receivables (IPC cash + Retention asset swap)
	var collected := 0
	var rem_rec: Array = []
	for r in receivables:
		if int(r["due_turn"]) <= turn_index:
			var amt := int(r["amount"])
			collected += amt
			company_cash += amt
			post_ledger_entry("company", str(r["kind"]), amt, str(r["label_ar"]), str(r["label_en"]), int(r.get("x", -1)), int(r.get("y", -1)), false)
		else:
			rem_rec.append(r)
	receivables = rem_rec
	if collected > 0:
		candidates.append({
			"prio": 80, "sev": "good",
			"tag_ar": "تحصيل نقدي", "tag_en": "Cash Collected",
			"text_ar": "تم تحصيل %s في خزينة الشركة." % fmt_money(collected),
			"text_en": "Collected %s into company cash." % fmt_money(collected),
			"theory_id": "ccc"
		})

	# 8. Burnout / energy / cash insolvency
	var excess_sites := maxi(0, sites.size() - get_max_parallel_sites())
	var work_stress := 4 + sites.size() * 3 + noise_burnout + (8 * excess_sites) + (14 if site_neglected else 0) + (5 if covid_active else 0)
	var recov := apt_recovery + (3 if marital_status == "married" else 0)
	burnout = clampi(burnout + work_stress - recov, 0, 100)
	energy = clampi(energy + 10 - (5 if burnout >= 65 else 0), 0, 100)
	if burnout >= 85:
		burnout_turns += 1
		candidates.append({
			"prio": 94, "sev": "bad",
			"tag_ar": "خطر احتراق", "tag_en": "Burnout Risk",
			"text_ar": "الاحتراق %d%% — ارتح أو طوّر السكن فورًا." % burnout,
			"text_en": "Burnout at %d%% — rest or upgrade home." % burnout,
			"theory_id": "burnout"
		})

	var cash_floor := -maxi(35000, int(round(float(maxi(0, compute_net_equity())) * 0.12)))
	if company_cash < cash_floor:
		negative_cash_turns += 1
		candidates.append({
			"prio": 95, "sev": "bad",
			"tag_ar": "عجز سيولة", "tag_en": "Cash Deficit",
			"text_ar": "كاش الشركة %s دون حد التسهيل — بع أرضًا أو ضخ رأسمال!" % fmt_money(company_cash),
			"text_en": "Company cash %s below credit line — sell land or inject equity!" % fmt_money(company_cash),
			"theory_id": "wc"
		})
	else:
		negative_cash_turns = 0

	var delta_cash := company_cash - start_cash
	if candidates.is_empty():
		candidates.append({
			"prio": 40, "sev": "neutral",
			"tag_ar": "ربع مستقر", "tag_en": "Steady Quarter",
			"text_ar": "تغير صافي النقد: %s." % fmt_money(delta_cash),
			"text_en": "Net cash change: %s." % fmt_money(delta_cash),
			"theory_id": "bsc"
		})

	candidates.sort_custom(func(a, b): return int(a["prio"]) > int(b["prio"]))
	last_report = candidates.slice(0, 3)
	actions_this_turn = 0

	# Check insolvency / burnout collapse
	if burnout >= 100:
		game_over = true
		outcome = "burnout_collapse"
		rank = "failed"
		final_equity = compute_net_equity()
	elif negative_cash_turns >= 2 or personal_cash < -5000:
		game_over = true
		outcome = "bankruptcy"
		rank = "failed"
		final_equity = compute_net_equity()
	else:
		var ended_y := get_year()
		var ended_q := get_quarter()
		turn_index += 1
		age = int(config.get("start_age", 25)) + int(turn_index / 4)
		ap = ap_max
		if not marriage_offered and marital_status == "single" and (age >= int(config.get("marriage_age_threshold", 30)) or personal_cash >= int(config.get("marriage_cash_threshold", 150000))):
			marriage_pending = true
			marriage_offered = true
		if not endless_mode and turn_index >= max_turns:
			game_over = true
			outcome = "completed"
			final_equity = compute_net_equity()
			_evaluate_rank()
		return {
			"ok": true, "ended_year": ended_y, "ended_q": ended_q,
			"delta_cash": delta_cash, "report": last_report,
			"game_over": game_over, "outcome": outcome, "rank": rank
		}

	return {
		"ok": true, "ended_year": get_year(), "ended_q": get_quarter(),
		"delta_cash": delta_cash, "report": last_report,
		"game_over": game_over, "outcome": outcome, "rank": rank
	}


func enable_endless_mode() -> void:
	endless_mode = true
	game_over = false
	outcome = ""


func compute_net_equity() -> int:
	## Strict IAS 16 Historical Cost: land valued ONLY at purchase_price (no floor bump!).
	var land_val := 0
	var bld_val := 0
	var bdefs: Dictionary = config.get("buildings", {})
	for t in tiles:
		if str(t["owner"]) == "player":
			if int(t.get("land_tier", 0)) >= 1:
				land_val += int(t.get("purchase_price", 0))
			var b_id := str(t["building"])
			if b_id != "" and b_id != "apartment" and bdefs.has(b_id):
				var lv := int(t["level"])
				var costs: Array = bdefs[b_id]["costs"]
				for i in range(lv):
					bld_val += int(costs[i])
	var rec_sum := 0
	for r in receivables:
		rec_sum += int(r["amount"])
	return company_cash + lg_restricted_cash + land_val + bld_val + rec_sum


func _evaluate_rank() -> void:
	var survived_both := shocks_survived.has("gfc_2008") and shocks_survived.has("covid_2020")
	if (
		era == 3 and
		final_equity >= 2400000 and
		int(stats["sites_completed"]) >= 8 and
		survived_both and
		owns_tier4() and
		burnout_turns == 0 and
		governance_violations == 0
	):
		rank = "legendary"
	elif era >= 2 and final_equity >= 800000 and int(stats["sites_completed"]) >= 4 and burnout < 85:
		rank = "thriving"
	elif final_equity >= 300000 and company_cash >= 0:
		rank = "stable"
	else:
		rank = "survived"


static func fmt_money(val: int) -> String:
	var sign_str := "−" if val < 0 else ""
	var a := absi(val)
	if a >= 1000000:
		return sign_str + ("%.2f" % (float(a) / 1000000.0)) + "M"
	if a >= 1000:
		return sign_str + str(int(round(float(a) / 1000.0))) + "K"
	return sign_str + str(a)


func save_to_dict() -> Dictionary:
	return {
		"schema_version": 2,
		"save_format": "godot4_g2_simcity",
		"seed": seed_value,
		"rng_state": rng.state,
		"turn_index": turn_index,
		"max_turns": max_turns,
		"endless_mode": endless_mode,
		"era": era,
		"age": age,
		"marital_status": marital_status,
		"marriage_offered": marriage_offered,
		"ap": ap,
		"energy": energy,
		"burnout": burnout,
		"burnout_turns": burnout_turns,
		"reputation": reputation,
		"governance_violations": governance_violations,
		"neglected_turns": neglected_turns,
		"actions_this_turn": actions_this_turn,
		"negative_cash_turns": negative_cash_turns,
		"company_cash": company_cash,
		"lg_restricted_cash": lg_restricted_cash,
		"personal_cash": personal_cash,
		"retained_earnings": retained_earnings,
		"delivered_sla_clients": delivered_sla_clients,
		"tiles": tiles,
		"sites": sites,
		"delivered_sites": delivered_sites,
		"pending_bids": pending_bids,
		"tender_cooldowns": tender_cooldowns,
		"tender_cycles": tender_cycles,
		"receivables": receivables,
		"ledger": ledger,
		"vo_pending": vo_pending,
		"vo_triggered_sites": vo_triggered_sites,
		"shocks_schedule": shocks_schedule,
		"active_shocks": active_shocks,
		"shocks_seen": shocks_seen,
		"shocks_survived": shocks_survived,
		"last_report": last_report,
		"last_note": last_note,
		"seen_theories": seen_theories,
		"game_over": game_over,
		"outcome": outcome,
		"rank": rank,
		"final_equity": final_equity,
		"stats": stats
	}


func load_from_dict(d: Dictionary) -> bool:
	var fmt := str(d.get("save_format", ""))
	if fmt == "godot4_g1_simcity":
		return _migrate_from_g1(d)
	if fmt != "godot4_g2_simcity":
		return false
	if not (d.get("tiles") is Array) or d["tiles"].size() != 144:
		return false
	seed_value = int(d.get("seed", 424242))
	rng.seed = seed_value
	if d.has("rng_state"):
		rng.state = int(d["rng_state"])
	turn_index = maxi(0, int(d.get("turn_index", 0)))
	max_turns = int(d.get("max_turns", 108))
	endless_mode = bool(d.get("endless_mode", false))
	era = clampi(int(d.get("era", 1)), 1, 3)
	age = clampi(int(d.get("age", 25)), 25, 110)
	marital_status = "married" if str(d.get("marital_status", "single")) == "married" else "single"
	marriage_offered = bool(d.get("marriage_offered", false))
	ap = clampi(int(d.get("ap", 6)), 0, ap_max)
	energy = clampi(int(d.get("energy", 85)), 0, 100)
	burnout = clampi(int(d.get("burnout", 10)), 0, 100)
	burnout_turns = maxi(0, int(d.get("burnout_turns", 0)))
	reputation = clampi(int(d.get("reputation", 52)), 0, 100)
	governance_violations = maxi(0, int(d.get("governance_violations", 0)))
	neglected_turns = maxi(0, int(d.get("neglected_turns", 0)))
	actions_this_turn = maxi(0, int(d.get("actions_this_turn", 0)))
	negative_cash_turns = maxi(0, int(d.get("negative_cash_turns", 0)))
	company_cash = int(d.get("company_cash", 240000))
	lg_restricted_cash = maxi(0, int(d.get("lg_restricted_cash", 0)))
	personal_cash = int(d.get("personal_cash", 25000))
	retained_earnings = int(d.get("retained_earnings", 0))
	delivered_sla_clients = maxi(0, int(d.get("delivered_sla_clients", 0)))
	tiles = []
	for rt in d["tiles"]:
		tiles.append({
			"x": clampi(int(rt.get("x", 0)), 0, 11),
			"y": clampi(int(rt.get("y", 0)), 0, 11),
			"zone": sanitize_text(str(rt.get("zone", "B")), 4),
			"land_tier": clampi(int(rt.get("land_tier", 0)), 0, 4),
			"site_id": sanitize_text(str(rt.get("site_id", "")), 8),
			"owner": sanitize_text(str(rt.get("owner", "none")), 12),
			"building": sanitize_text(str(rt.get("building", "")), 20),
			"level": clampi(int(rt.get("level", 0)), 0, 3),
			"build_turns_left": clampi(int(rt.get("build_turns_left", 0)), 0, 5),
			"purchase_price": maxi(0, int(rt.get("purchase_price", 0)))
		})
	sites = d.get("sites", []).duplicate(true)
	delivered_sites = d.get("delivered_sites", []).duplicate(true)
	pending_bids = d.get("pending_bids", []).duplicate(true)
	tender_cooldowns = d.get("tender_cooldowns", {}).duplicate(true)
	tender_cycles = d.get("tender_cycles", {}).duplicate(true)
	receivables = d.get("receivables", []).duplicate(true)
	ledger = []
	for lg in d.get("ledger", []):
		ledger.append({
			"id": int(lg.get("id", 0)),
			"turn": int(lg.get("turn", 0)),
			"year": int(lg.get("year", 2000)),
			"quarter": int(lg.get("quarter", 1)),
			"wallet": "personal" if str(lg.get("wallet", "company")) == "personal" else "company",
			"category": sanitize_text(str(lg.get("category", "")), 24),
			"amount": int(lg.get("amount", 0)),
			"balance_after": int(lg.get("balance_after", 0)),
			"x": int(lg.get("x", -1)),
			"y": int(lg.get("y", -1)),
			"note_ar": sanitize_text(str(lg.get("note_ar", "")), 120),
			"note_en": sanitize_text(str(lg.get("note_en", "")), 120)
		})
	vo_pending = d.get("vo_pending", {}).duplicate(true)
	vo_triggered_sites = d.get("vo_triggered_sites", {}).duplicate(true)
	shocks_schedule = d.get("shocks_schedule", []).duplicate(true)
	active_shocks = d.get("active_shocks", []).duplicate(true)
	shocks_seen = d.get("shocks_seen", {}).duplicate(true)
	shocks_survived = d.get("shocks_survived", {}).duplicate(true)
	last_report = d.get("last_report", []).duplicate(true)
	last_note = d.get("last_note", {}).duplicate(true)
	seen_theories = d.get("seen_theories", {}).duplicate(true)
	game_over = bool(d.get("game_over", false))
	outcome = sanitize_text(str(d.get("outcome", "")), 24)
	rank = sanitize_text(str(d.get("rank", "")), 24)
	final_equity = int(d.get("final_equity", 0))
	if d.get("stats") is Dictionary:
		stats = d["stats"].duplicate(true)
	return true


func _migrate_from_g1(g1: Dictionary) -> bool:
	new_game(int(g1.get("seed", 424242)))
	company_cash = int(g1.get("company_cash", 240000))
	personal_cash = int(g1.get("personal_cash", 25000))
	reputation = clampi(int(g1.get("reputation", 52)), 0, 100)
	retained_earnings = int(g1.get("retained_earnings", 0))
	# Preserve legacy owned tiles with one-time historical fallback price
	if g1.get("tiles") is Array and g1["tiles"].size() == 144:
		for i in range(144):
			var ot: Dictionary = g1["tiles"][i]
			if str(ot.get("owner", "none")) == "player":
				tiles[i]["owner"] = "player"
				tiles[i]["building"] = sanitize_text(str(ot.get("building", "")), 20)
				tiles[i]["level"] = clampi(int(ot.get("level", 1)), 0, 3)
				var pp := int(ot.get("purchase_price", 0))
				if pp <= 0 and int(tiles[i]["land_tier"]) >= 1:
					var tdef: Dictionary = config.get("land_tiers", {}).get(str(int(tiles[i]["land_tier"])), {"base": 28000})
					pp = int(tdef.get("base", 28000))
				tiles[i]["purchase_price"] = pp
	return true


func save_game_file() -> bool:
	if FileAccess.file_exists(SAVE_PATH):
		var old_f := FileAccess.open(SAVE_PATH, FileAccess.READ)
		if old_f:
			var bak_f := FileAccess.open(SAVE_BAK_PATH, FileAccess.WRITE)
			if bak_f:
				bak_f.store_string(old_f.get_as_text())
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if not f:
		return false
	f.store_string(JSON.stringify(save_to_dict()))
	return true


func load_game_file() -> bool:
	for path in [SAVE_PATH, SAVE_BAK_PATH, LEGACY_G1_SAVE_PATH]:
		if FileAccess.file_exists(path):
			var f := FileAccess.open(path, FileAccess.READ)
			if f:
				var parsed = JSON.parse_string(f.get_as_text())
				if parsed is Dictionary and load_from_dict(parsed):
					return true
	return false
