extends Node
## Main GameController for CEO Empire (إمبراطورية CEO) — G2 Historical Empire Edition (2000-2026+).
## Full Bilingual AR (RTL) / EN (LTR) with instant runtime switch, 4-Tier Land Affordability Overlay,
## Multi-Project Tenders Sheet, Age of Empires 3-Era Timeline, Non-Blocking Era Banner,
## and Game-First Optional 3-Line Smart Note.

var core: EconomyCore
var world: WorldController
var i18n: I18n
var sfx: SoundFX
var custom_font: Font = null
var post_layer: CanvasLayer = null
var post_rect: ColorRect = null
var post_fx_enabled: bool = true

# Roots for instant RTL <-> LTR switching
var ui_root: Control
var sheet_root: Control
var modal_root: Control
var start_overlay: Control
var safe_margin: MarginContainer

# TopHUD + Energy bar + Banner + Legend
var top_hud: PanelContainer
var btn_era_pill: Button
var lbl_date_ap: Label
var btn_corp: Button
var btn_pers: Button
var btn_lang_hud: Button
var btn_log: Button
var energy_bar: ColorRect
var quarter_bar: ColorRect
var btn_objective: Button
var btn_advisors: Button
var btn_chase_cam: Button
var btn_claim_hud: Button
var lbl_wealth: Label
var spd_buttons: Dictionary = {}
var tick_panel: PanelContainer
var lbl_ticker: Label
var land_legend: PanelContainer
var era_banner: PanelContainer
var era_banner_timer: float = 0.0
var toast_label: Label
var toast_timer: float = 0.0

# BuildDock buttons
var build_dock: PanelContainer
var btn_dock_land: Button
var btn_dock_build: Button
var btn_dock_tenders: Button
var btn_dock_supply: Button
var btn_dock_era: Button
var btn_dock_next: Button

# Sheets & Modals
var sheet_scrim: ColorRect
var tile_inspector: PanelContainer
var build_palette: PanelContainer
var tenders_sheet: PanelContainer
var supply_sheet: PanelContainer
var treasury_sheet: PanelContainer
var advisors_sheet: PanelContainer
var era_sheet: PanelContainer
var weekly_report: PanelContainer
var notebook_drawer: PanelContainer
var modal_scrim: ColorRect
var note_dialog: PanelContainer
var theory_dialog: PanelContainer
var marriage_dialog: PanelContainer
var quarter_dialog: PanelContainer

var active_build_id: String = ""
var pending_build_tile := Vector2i(-1, -1)
var inspected_tile := Vector2i(-1, -1)
var tenders_tab := "available"
var selected_adv_pct: int = 15
var supply_tab := "buy"
var backup_bid_mode: bool = false
var nb_tab := "ledger"
var bank_tenor_mode := "bridge" # bridge (match project remaining) | growth (6Q)
var supply_qty: Dictionary = {"equipment": 1, "structure": 1, "finishing": 1, "elv_systems": 1}
# M1 Live Clock (0=Pause, 1=1x [18s/Q], 2=2x [9s/Q], 4=4x [4.5s/Q])
var sim_speed: int = 1
var quarter_elapsed: float = 0.0
const BASE_Q_SECONDS := 18.0
var _last_seen_shock_cnt: int = 0
var _last_era_ready: bool = false

# Warm sunlit palette (WCAG >= 5.0:1 verified by studio-ui-designer)
const BG_CREAM := Color("#FBF7F0")
const CARD_WHITE := Color("#FFFFFF")
const SURFACE_INSET := Color("#F3ECE0")
const INK_DARK := Color("#14213D")
const INK_BODY := Color("#334155")
const INK_MUTED := Color("#475569")
const PRIMARY_TEAL := Color("#0F766E")
const TEAL_TEXT := Color("#0B5D56")
const TEAL_BG := Color("#E6F4F1")
const GOOD_GREEN := Color("#15803D")
const BAD_RED := Color("#B91C1C")
const AMBER_BG := Color("#FEF3C7")
const AMBER_INK := Color("#92400E")
const AMBER_BORDER := Color("#B45309")
const BORDER_WARM := Color("#E2D8C7")


func _ready() -> void:
	get_tree().set_quit_on_go_back(false)
	i18n = I18n.new()
	_load_arabic_font()
	sfx = SoundFX.new()
	add_child(sfx)
	core = EconomyCore.new()
	core.new_game(424242)

	_build_scene_tree()
	_apply_safe_area()
	get_viewport().size_changed.connect(_apply_safe_area)

	world.setup(core)
	_apply_language_direction()
	_refresh_hud()


func _process(delta: float) -> void:
	if toast_timer > 0.0:
		toast_timer -= delta
		if toast_timer <= 0.0 and toast_label:
			toast_label.visible = false
	if era_banner_timer > 0.0:
		era_banner_timer -= delta
		if era_banner_timer <= 0.0 and era_banner:
			era_banner.visible = false
	# M1 Live Real-Time Quarter Clock (auto-pauses on overlays, sheets, modals, or important decisions)
	if sim_speed > 0 and core and not core.game_over and start_overlay and not start_overlay.visible and not _any_sheet_open() and not _any_modal_open():
		var dur := BASE_Q_SECONDS / float(sim_speed)
		quarter_elapsed += delta
		if quarter_bar:
			quarter_bar.anchor_right = clampf(quarter_elapsed / dur, 0.0, 1.0)
		if quarter_elapsed >= dur:
			quarter_elapsed = 0.0
			if quarter_bar:
				quarter_bar.anchor_right = 0.0
			_on_end_quarter(true)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		if theory_dialog and theory_dialog.visible or note_dialog and note_dialog.visible or marriage_dialog and marriage_dialog.visible:
			_hide_modals()
		elif _any_sheet_open():
			_hide_sheets()
		elif world and world.mode != "inspect":
			world.mode = "inspect"
			land_legend.visible = false
			world.queue_redraw()


func _any_sheet_open() -> bool:
	for s in [tile_inspector, build_palette, tenders_sheet, supply_sheet, treasury_sheet, advisors_sheet, era_sheet, weekly_report, notebook_drawer]:
		if s and s.visible:
			return true
	return false


func _any_modal_open() -> bool:
	for m in [note_dialog, theory_dialog, marriage_dialog, quarter_dialog]:
		if m and m.visible:
			return true
	return false


func _load_single_font(fpath: String) -> Font:
	if ResourceLoader.exists(fpath):
		var res := load(fpath)
		if res is Font:
			return res
	if FileAccess.file_exists(fpath):
		var ff := FontFile.new()
		var err := ff.load_dynamic_font(fpath)
		if err == OK:
			return ff
	return null


func _load_arabic_font() -> void:
	var ar_font := _load_single_font("res://assets/fonts/ReadexPro-Arabic.woff2")
	var lat_font := _load_single_font("res://assets/fonts/ReadexPro-Latin.woff2")
	if ar_font:
		var fv := FontVariation.new()
		fv.base_font = ar_font
		var fbs: Array[Font] = []
		if lat_font:
			fbs.append(lat_font)
		if ThemeDB.fallback_font:
			fbs.append(ThemeDB.fallback_font)
		fv.fallbacks = fbs
		custom_font = fv
	elif lat_font:
		custom_font = lat_font
	if custom_font:
		var t := Theme.new()
		t.default_font = custom_font
		get_tree().root.theme = t


func _make_style(bg: Color, border: Color = BORDER_WARM, radius: int = 12, bw: int = 1, pad: int = 10) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(bw)
	sb.set_corner_radius_all(radius)
	sb.content_margin_left = pad
	sb.content_margin_right = pad
	sb.content_margin_top = pad
	sb.content_margin_bottom = pad
	return sb


func _style_label(lbl: Label, size: int = 14, col: Color = INK_DARK, align: int = -1) -> void:
	if custom_font:
		lbl.add_theme_font_override("font", custom_font)
	lbl.add_theme_font_size_override("font_size", size)
	lbl.add_theme_color_override("font_color", col)
	if align == -1:
		lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT if i18n.is_rtl() else HORIZONTAL_ALIGNMENT_LEFT
	else:
		lbl.horizontal_alignment = align


func _make_button(txt: String, bg: Color = SURFACE_INSET, fg: Color = INK_DARK, min_h: int = 44, font_sz: int = 13) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(44, min_h)
	if custom_font:
		b.add_theme_font_override("font", custom_font)
	b.add_theme_font_size_override("font_size", font_sz)
	b.add_theme_color_override("font_color", fg)
	b.add_theme_color_override("font_hover_color", fg)
	b.add_theme_color_override("font_pressed_color", fg)
	b.add_theme_stylebox_override("normal", _make_style(bg, BORDER_WARM, 10, 1, 6))
	b.add_theme_stylebox_override("hover", _make_style(bg.lightened(0.05), PRIMARY_TEAL, 10, 2, 6))
	b.add_theme_stylebox_override("pressed", _make_style(bg.darkened(0.08), PRIMARY_TEAL, 10, 2, 6))
	b.add_theme_stylebox_override("disabled", _make_style(Color("#E5DFD5"), BORDER_WARM, 10, 1, 6))
	b.add_theme_color_override("font_disabled_color", Color("#64748B"))
	return b


func _build_scene_tree() -> void:
	world = WorldController.new()
	world.name = "WorldRoot"
	world.label_font = custom_font
	world.tile_tapped.connect(_on_tile_tapped)
	add_child(world)

	# M2-C Pillar 5: Post-Processing Layer STRICTLY below hud_layer (layer 5 < 10) & click-through!
	post_layer = CanvasLayer.new()
	post_layer.name = "PostProcessLayer"
	post_layer.layer = 5
	post_layer.visible = post_fx_enabled
	add_child(post_layer)

	post_rect = ColorRect.new()
	post_rect.name = "GoldenHourPostFX"
	post_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	post_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if ResourceLoader.exists("res://shaders/golden_hour_post.gdshader"):
		var sh := load("res://shaders/golden_hour_post.gdshader") as Shader
		if sh != null:
			var sm := ShaderMaterial.new()
			sm.shader = sh
			post_rect.material = sm
	post_layer.add_child(post_rect)

	var hud_layer := CanvasLayer.new()
	hud_layer.layer = 10
	add_child(hud_layer)

	ui_root = Control.new()
	ui_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_layer.add_child(ui_root)

	safe_margin = MarginContainer.new()
	safe_margin.set_anchors_preset(Control.PRESET_FULL_RECT)
	safe_margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_root.add_child(safe_margin)

	var main_v := VBoxContainer.new()
	main_v.add_theme_constant_override("separation", 0)
	main_v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	safe_margin.add_child(main_v)

	# TopHUD (48px, Executive Navy #0F172A + Gold #D97706)
	top_hud = PanelContainer.new()
	top_hud.custom_minimum_size = Vector2(0, 48)
	var th_style := _make_style(Color("#0F172A"), Color("#D97706"), 0, 1, 4)
	th_style.content_margin_top = 2
	th_style.content_margin_bottom = 2
	top_hud.add_theme_stylebox_override("panel", th_style)
	top_hud.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(top_hud)

	var top_h := HBoxContainer.new()
	top_h.add_theme_constant_override("separation", 4)
	top_hud.add_child(top_h)

	btn_era_pill = _make_button("ع1", Color("#D97706"), Color.WHITE, 44, 12)
	btn_era_pill.custom_minimum_size = Vector2(44, 44)
	btn_era_pill.add_theme_stylebox_override("normal", _make_style(Color("#D97706"), Color("#FDE68A"), 10, 1, 2))
	btn_era_pill.pressed.connect(_open_era_sheet)
	top_h.add_child(btn_era_pill)

	lbl_date_ap = _add_hud_cell(top_h, 1.35, "2000 Q1\nAP 6/6")
	lbl_date_ap.add_theme_color_override("font_color", Color("#F8FAFC"))
	btn_corp = _make_button("شركة\n240K", Color("#1E293B"), Color("#34D399"), 44, 11)
	btn_corp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_corp.size_flags_stretch_ratio = 1.05
	btn_corp.add_theme_stylebox_override("normal", _make_style(Color("#1E293B"), Color("#334155"), 8, 1, 2))
	btn_corp.pressed.connect(_open_treasury_sheet)
	top_h.add_child(btn_corp)

	btn_pers = _make_button("شخصي\n25K", Color("#1E293B"), Color("#FDE68A"), 44, 11)
	btn_pers.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_pers.size_flags_stretch_ratio = 0.95
	btn_pers.add_theme_stylebox_override("normal", _make_style(Color("#1E293B"), Color("#334155"), 8, 1, 2))
	btn_pers.pressed.connect(_open_treasury_sheet)
	top_h.add_child(btn_pers)

	btn_lang_hud = _make_button("EN", Color("#1E293B"), Color("#E2E8F0"), 44, 12)
	btn_lang_hud.custom_minimum_size = Vector2(44, 44)
	btn_lang_hud.pressed.connect(_on_toggle_lang)
	top_h.add_child(btn_lang_hud)

	btn_log = _make_button("دفتر", Color("#1E293B"), Color("#E2E8F0"), 44, 12)
	btn_log.custom_minimum_size = Vector2(46, 44)
	btn_log.pressed.connect(_open_notebook)
	top_h.add_child(btn_log)

	# 3px sleek Energy Bar flush under TopHUD
	var ebar_bg := ColorRect.new()
	ebar_bg.color = SURFACE_INSET
	ebar_bg.custom_minimum_size = Vector2(0, 3)
	ebar_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	main_v.add_child(ebar_bg)

	energy_bar = ColorRect.new()
	energy_bar.color = GOOD_GREEN
	energy_bar.custom_minimum_size = Vector2(0, 3)
	energy_bar.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	energy_bar.size_flags_horizontal = Control.SIZE_FILL
	ebar_bg.add_child(energy_bar)

	# M1: 3px Quarter Progress Bar (live clock)
	var qbar_bg := ColorRect.new()
	qbar_bg.color = Color("#CBD5E1")
	qbar_bg.custom_minimum_size = Vector2(0, 3)
	qbar_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	main_v.add_child(qbar_bg)

	quarter_bar = ColorRect.new()
	quarter_bar.color = PRIMARY_TEAL
	quarter_bar.custom_minimum_size = Vector2(0, 3)
	quarter_bar.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	quarter_bar.anchor_right = 0.0
	qbar_bg.add_child(quarter_bar)

	# M1: Row A — Full-width Campaign Objective Strip (28px, zero mid-word truncation at 390x844)
	var obj_panel := PanelContainer.new()
	obj_panel.custom_minimum_size = Vector2(0, 28)
	var obj_st := _make_style(Color("#F6F1E7"), BORDER_WARM, 0, 1, 4)
	obj_st.content_margin_top = 1
	obj_st.content_margin_bottom = 1
	obj_panel.add_theme_stylebox_override("panel", obj_st)
	obj_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(obj_panel)

	btn_objective = _make_button("الهدف 1/6", TEAL_BG, TEAL_TEXT, 26, 11)
	btn_objective.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_objective.clip_text = true
	btn_objective.alignment = HORIZONTAL_ALIGNMENT_CENTER
	btn_objective.pressed.connect(_on_objective_pressed)
	obj_panel.add_child(btn_objective)

	# M2-B: Row B — Team Advisors + Chase Camera + Simulation Speed Strip (38px)
	var ctrl_panel := PanelContainer.new()
	ctrl_panel.custom_minimum_size = Vector2(0, 38)
	var ctrl_st := _make_style(Color("#F6F1E7"), BORDER_WARM, 0, 1, 4)
	ctrl_st.content_margin_top = 2
	ctrl_st.content_margin_bottom = 2
	ctrl_panel.add_theme_stylebox_override("panel", ctrl_st)
	ctrl_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(ctrl_panel)

	var obj_h := HBoxContainer.new()
	obj_h.add_theme_constant_override("separation", 5)
	ctrl_panel.add_child(obj_h)

	btn_advisors = _make_button("الفريق", AMBER_BG, AMBER_INK, 34, 12)
	btn_advisors.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_advisors.pressed.connect(_open_advisors_sheet)
	obj_h.add_child(btn_advisors)

	btn_chase_cam = _make_button("متابعة", SURFACE_INSET, INK_DARK, 34, 12)
	btn_chase_cam.custom_minimum_size = Vector2(68, 34)
	btn_chase_cam.pressed.connect(_on_toggle_chase_cam)
	obj_h.add_child(btn_chase_cam)

	spd_buttons.clear()
	for sp_item in [{"v": 0, "t": "||"}, {"v": 1, "t": "1x"}, {"v": 2, "t": "2x"}, {"v": 4, "t": "4x"}]:
		var sv: int = int(sp_item["v"])
		var sb := _make_button(str(sp_item["t"]), SURFACE_INSET, INK_DARK, 34, 12)
		sb.custom_minimum_size = Vector2(36, 34)
		sb.pressed.connect(func(): _set_sim_speed(sv))
		obj_h.add_child(sb)
		spd_buttons[sv] = sb

	# M2-B: Compact HUD Wealth Clarity + One-Tap Claim IPC Strip (24px)
	var wealth_panel := PanelContainer.new()
	wealth_panel.custom_minimum_size = Vector2(0, 24)
	var wp_st := _make_style(Color("#0F172A"), Color("#334155"), 0, 1, 4)
	wp_st.content_margin_top = 1
	wp_st.content_margin_bottom = 1
	wealth_panel.add_theme_stylebox_override("panel", wp_st)
	wealth_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(wealth_panel)

	var wh := HBoxContainer.new()
	wh.add_theme_constant_override("separation", 6)
	wealth_panel.add_child(wh)

	lbl_wealth = Label.new()
	lbl_wealth.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl_wealth.clip_text = true
	lbl_wealth.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_style_label(lbl_wealth, 11, Color("#E2E8F0"), HORIZONTAL_ALIGNMENT_CENTER)
	wh.add_child(lbl_wealth)

	btn_claim_hud = _make_button("صرف مستخلص", Color("#F59E0B"), Color("#0F172A"), 22, 10)
	btn_claim_hud.visible = false
	btn_claim_hud.custom_minimum_size = Vector2(98, 22)
	btn_claim_hud.pressed.connect(func(): _on_claim_ipc(-1))
	wh.add_child(btn_claim_hud)

	# M1: Live Market Ticker Strip (22px dark navy)
	tick_panel = PanelContainer.new()
	tick_panel.custom_minimum_size = Vector2(0, 22)
	var tick_st := _make_style(INK_DARK, AMBER_BORDER, 0, 1, 6)
	tick_st.content_margin_top = 1
	tick_st.content_margin_bottom = 1
	tick_panel.add_theme_stylebox_override("panel", tick_st)
	tick_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	main_v.add_child(tick_panel)

	lbl_ticker = Label.new()
	lbl_ticker.clip_text = true
	lbl_ticker.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_style_label(lbl_ticker, 11, Color("#FDE68A"), HORIZONTAL_ALIGNMENT_CENTER)
	tick_panel.add_child(lbl_ticker)

	# Playfield Spacer
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	main_v.add_child(spacer)

	# Land Affordability Legend Pill (only shown in buy_land mode)
	land_legend = PanelContainer.new()
	land_legend.visible = false
	land_legend.add_theme_stylebox_override("panel", _make_style(BG_CREAM, BORDER_WARM, 999, 1, 6))
	land_legend.position = Vector2(16, 168)
	ui_root.add_child(land_legend)

	# Non-blocking celebratory Era Banner
	era_banner = PanelContainer.new()
	era_banner.visible = false
	era_banner.add_theme_stylebox_override("panel", _make_style(INK_DARK, AMBER_BORDER, 14, 2, 12))
	era_banner.set_anchors_preset(Control.PRESET_TOP_WIDE)
	era_banner.position = Vector2(12, 168)
	ui_root.add_child(era_banner)

	# Floating Toast
	toast_label = Label.new()
	toast_label.visible = false
	toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	toast_label.add_theme_stylebox_override("normal", _make_style(INK_DARK, AMBER_BORDER, 10, 1, 8))
	_style_label(toast_label, 12, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER)
	main_v.add_child(toast_label)

	# BuildDock (56px flush bottom, Executive Navy #0F172A + Teal primary CTA)
	build_dock = PanelContainer.new()
	build_dock.custom_minimum_size = Vector2(0, 56)
	build_dock.add_theme_stylebox_override("panel", _make_style(Color("#0F172A"), Color("#D97706"), 0, 1, 4))
	build_dock.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(build_dock)

	var dock_h := HBoxContainer.new()
	dock_h.add_theme_constant_override("separation", 4)
	build_dock.add_child(dock_h)

	btn_dock_land = _make_button("أرض", Color("#1E293B"), Color("#F8FAFC"), 48, 12)
	btn_dock_land.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_land.pressed.connect(func(): _enter_mode("buy_land"))
	dock_h.add_child(btn_dock_land)

	btn_dock_build = _make_button("بناء", Color("#1E293B"), Color("#F8FAFC"), 48, 12)
	btn_dock_build.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_build.pressed.connect(_open_build_palette)
	dock_h.add_child(btn_dock_build)

	btn_dock_tenders = _make_button("المناقصات", Color("#1E293B"), Color("#F8FAFC"), 48, 12)
	btn_dock_tenders.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_tenders.size_flags_stretch_ratio = 1.25
	btn_dock_tenders.pressed.connect(_open_tenders_sheet)
	dock_h.add_child(btn_dock_tenders)

	btn_dock_supply = _make_button("المخزن", Color("#1E293B"), Color("#F8FAFC"), 48, 12)
	btn_dock_supply.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_supply.pressed.connect(_open_supply_sheet)
	dock_h.add_child(btn_dock_supply)

	btn_dock_era = _make_button("العصر", Color("#1E293B"), Color("#F8FAFC"), 48, 12)
	btn_dock_era.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_era.pressed.connect(_open_era_sheet)
	dock_h.add_child(btn_dock_era)

	btn_dock_next = _make_button("الربع التالي «", PRIMARY_TEAL, Color.WHITE, 48, 12)
	btn_dock_next.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_dock_next.size_flags_stretch_ratio = 1.45
	btn_dock_next.pressed.connect(_on_end_quarter)
	dock_h.add_child(btn_dock_next)

	# 3. Sheet Layer
	var sheet_layer := CanvasLayer.new()
	sheet_layer.layer = 15
	add_child(sheet_layer)

	sheet_root = Control.new()
	sheet_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheet_layer.add_child(sheet_root)

	sheet_scrim = ColorRect.new()
	sheet_scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_scrim.color = Color(0.08, 0.13, 0.24, 0.38)
	sheet_scrim.visible = false
	sheet_scrim.gui_input.connect(func(ev):
		if ev is InputEventMouseButton and ev.pressed:
			_hide_sheets()
	)
	sheet_root.add_child(sheet_scrim)

	var sheet_anchor := VBoxContainer.new()
	sheet_anchor.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_anchor.alignment = BoxContainer.ALIGNMENT_END
	sheet_anchor.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheet_root.add_child(sheet_anchor)

	tile_inspector = _create_sheet_panel(sheet_anchor)
	build_palette = _create_sheet_panel(sheet_anchor)
	tenders_sheet = _create_sheet_panel(sheet_anchor)
	supply_sheet = _create_sheet_panel(sheet_anchor)
	treasury_sheet = _create_sheet_panel(sheet_anchor)
	advisors_sheet = _create_sheet_panel(sheet_anchor)
	era_sheet = _create_sheet_panel(sheet_anchor)
	weekly_report = _create_sheet_panel(sheet_anchor)
	notebook_drawer = _create_sheet_panel(sheet_anchor)

	var dock_res := Control.new()
	dock_res.custom_minimum_size = Vector2(0, 58)
	dock_res.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheet_anchor.add_child(dock_res)

	# 4. Modal Layer
	var modal_layer := CanvasLayer.new()
	modal_layer.layer = 20
	add_child(modal_layer)

	modal_root = Control.new()
	modal_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	modal_layer.add_child(modal_root)

	modal_scrim = ColorRect.new()
	modal_scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal_scrim.color = Color(0.06, 0.09, 0.16, 0.58)
	modal_scrim.visible = false
	modal_root.add_child(modal_scrim)

	var center_m := CenterContainer.new()
	center_m.set_anchors_preset(Control.PRESET_FULL_RECT)
	center_m.mouse_filter = Control.MOUSE_FILTER_IGNORE
	modal_root.add_child(center_m)

	note_dialog = PanelContainer.new()
	note_dialog.visible = false
	note_dialog.custom_minimum_size = Vector2(346, 0)
	note_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, AMBER_BORDER, 16, 2, 16))
	center_m.add_child(note_dialog)

	theory_dialog = PanelContainer.new()
	theory_dialog.visible = false
	theory_dialog.custom_minimum_size = Vector2(346, 0)
	theory_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, PRIMARY_TEAL, 16, 2, 16))
	center_m.add_child(theory_dialog)

	marriage_dialog = PanelContainer.new()
	marriage_dialog.visible = false
	marriage_dialog.custom_minimum_size = Vector2(346, 0)
	marriage_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, AMBER_BORDER, 16, 2, 16))
	center_m.add_child(marriage_dialog)

	quarter_dialog = PanelContainer.new()
	quarter_dialog.visible = false
	quarter_dialog.custom_minimum_size = Vector2(346, 0)
	quarter_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, PRIMARY_TEAL, 16, 2, 16))
	center_m.add_child(quarter_dialog)

	start_overlay = ColorRect.new()
	start_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	start_overlay.color = Color(0.95, 0.92, 0.86, 0.94)
	modal_root.add_child(start_overlay)
	_rebuild_start_overlay()


func _create_sheet_panel(parent: Control) -> PanelContainer:
	var p := PanelContainer.new()
	p.visible = false
	p.add_theme_stylebox_override("panel", _make_style(BG_CREAM, BORDER_WARM, 16, 2, 12))
	p.mouse_filter = Control.MOUSE_FILTER_STOP
	parent.add_child(p)
	return p


func _add_hud_cell(parent: HBoxContainer, stretch: float, txt: String) -> Label:
	var lbl := Label.new()
	lbl.text = txt
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.size_flags_stretch_ratio = stretch
	lbl.clip_text = true
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_style_label(lbl, 11, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	parent.add_child(lbl)
	return lbl


func _clear_children(c: Control) -> void:
	for ch in c.get_children():
		ch.queue_free()


func _load_hero_texture() -> Texture2D:
	var hpath := "res://assets/ui/start_hero.png"
	if ResourceLoader.exists(hpath):
		var r := load(hpath)
		if r is Texture2D:
			return r
	var img := Image.load_from_file(ProjectSettings.globalize_path(hpath))
	if img and not img.is_empty():
		return ImageTexture.create_from_image(img)
	return null


func _rebuild_start_overlay() -> void:
	## AAA Full-Bleed Key Art Title Screen (Cairo & Nile skyline + curved glass HQ + cranes).
	_clear_children(start_overlay)
	start_overlay.color = Color("#0B1120")

	var hero_tex := _load_hero_texture()
	if hero_tex != null:
		var bg_rect := TextureRect.new()
		bg_rect.texture = hero_tex
		bg_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		bg_rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		bg_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
		bg_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
		start_overlay.add_child(bg_rect)

	# Smooth vertical twilight scrim so skyline & cranes shine on top and typography pops below
	var grad := Gradient.new()
	grad.offsets = PackedFloat32Array([0.0, 0.42, 0.72, 1.0])
	grad.colors = PackedColorArray([
		Color(0.05, 0.09, 0.16, 0.25),
		Color(0.05, 0.09, 0.16, 0.15),
		Color(0.05, 0.09, 0.16, 0.86),
		Color(0.04, 0.07, 0.13, 0.97)
	])
	var gtex := GradientTexture2D.new()
	gtex.gradient = grad
	gtex.fill_from = Vector2(0.5, 0.0)
	gtex.fill_to = Vector2(0.5, 1.0)
	var scrim := TextureRect.new()
	scrim.texture = gtex
	scrim.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	scrim.stretch_mode = TextureRect.STRETCH_SCALE
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	scrim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	start_overlay.add_child(scrim)

	var outer_m := MarginContainer.new()
	outer_m.set_anchors_preset(Control.PRESET_FULL_RECT)
	outer_m.add_theme_constant_override("margin_left", 16)
	outer_m.add_theme_constant_override("margin_right", 16)
	outer_m.add_theme_constant_override("margin_top", 22)
	outer_m.add_theme_constant_override("margin_bottom", 28)
	start_overlay.add_child(outer_m)

	var root_v := VBoxContainer.new()
	root_v.add_theme_constant_override("separation", 10)
	outer_m.add_child(root_v)

	var is_desktop := get_viewport().get_visible_rect().size.x >= 900

	# Clean floating top bar: ONLY crisp AR/EN toggle (no jargon/feature pills on title screen)
	var top_row := HBoxContainer.new()
	top_row.add_theme_constant_override("separation", 8)
	root_v.add_child(top_row)

	var top_spacer := Control.new()
	top_spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top_spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_row.add_child(top_spacer)

	var lbtn := _make_button(i18n.t("btn_lang_toggle"), Color(0.06, 0.09, 0.16, 0.80), Color("#F8FAFC"), 44, 14)
	lbtn.add_theme_stylebox_override("normal", _make_style(Color(0.06, 0.09, 0.16, 0.80), Color("#94A3B8"), 10, 1, 6))
	lbtn.custom_minimum_size = Vector2(68, 44)
	lbtn.pressed.connect(_on_toggle_lang)
	top_row.add_child(lbtn)

	# Open skyline window spacer
	var sky_spacer := Control.new()
	sky_spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sky_spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root_v.add_child(sky_spacer)

	# Clean AAA Lower Hero Title Block: large bold title + single crisp line + big CTAs
	var hero_center := CenterContainer.new()
	root_v.add_child(hero_center)

	var hero_v := VBoxContainer.new()
	hero_v.custom_minimum_size = Vector2(460 if is_desktop else 350, 0)
	hero_v.add_theme_constant_override("separation", 14)
	hero_center.add_child(hero_v)

	var title := Label.new()
	title.text = i18n.t("app_title")
	_style_label(title, 48 if is_desktop else 38, Color("#FFFFFF"), HORIZONTAL_ALIGNMENT_CENTER)
	title.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.80))
	title.add_theme_constant_override("shadow_offset_y", 3)
	hero_v.add_child(title)

	var sub := Label.new()
	sub.text = i18n.t("start_sub_clean")
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(sub, 18 if is_desktop else 16, Color("#F1F5F9"), HORIZONTAL_ALIGNMENT_CENTER)
	sub.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.72))
	sub.add_theme_constant_override("shadow_offset_y", 2)
	hero_v.add_child(sub)

	# Vivid Gold-Trimmed Primary Start CTA
	var btn_start := _make_button(i18n.t("btn_start") + " " + i18n.arrow_next(), PRIMARY_TEAL, Color.WHITE, 56, 18)
	btn_start.add_theme_stylebox_override("normal", _make_style(Color("#0F766E"), Color("#F59E0B"), 14, 2, 12))
	btn_start.pressed.connect(func():
		core.new_game(int(Time.get_unix_time_from_system()) & 0x7FFFFFFF)
		core.save_game_file()
		start_overlay.visible = false
		world.reset_default_view()
		_refresh_hud()
		world.queue_redraw()
	)
	hero_v.add_child(btn_start)

	if FileAccess.file_exists(EconomyCore.SAVE_PATH) or FileAccess.file_exists(EconomyCore.LEGACY_G1_SAVE_PATH):
		var btn_res := _make_button(i18n.t("btn_resume"), Color(0.09, 0.14, 0.24, 0.88), Color("#FDE68A"), 50, 16)
		btn_res.add_theme_stylebox_override("normal", _make_style(Color(0.09, 0.14, 0.24, 0.88), Color("#64748B"), 12, 1, 10))
		btn_res.pressed.connect(func():
			if core.load_game_file():
				start_overlay.visible = false
				world.reset_default_view()
				_refresh_hud()
				world.queue_redraw()
		)
		hero_v.add_child(btn_res)


func _apply_safe_area() -> void:
	if safe_margin == null or world == null:
		return
	var top_pad := 0
	var bot_pad := 0
	if OS.has_feature("mobile"):
		var sa := DisplayServer.get_display_safe_area()
		var win_sz := DisplayServer.window_get_size()
		var vp_sz := get_viewport().get_visible_rect().size
		if win_sz.y > 0:
			var scale_y := vp_sz.y / maxf(1.0, float(win_sz.y))
			top_pad = maxi(0, int(sa.position.y * scale_y))
			bot_pad = maxi(0, int((win_sz.y - (sa.position.y + sa.size.y)) * scale_y))
	safe_margin.add_theme_constant_override("margin_top", top_pad)
	safe_margin.add_theme_constant_override("margin_bottom", bot_pad)
	_reposition_hud_overlays()


func _get_top_hud_bottom() -> float:
	var fallback := float(safe_margin.get_theme_constant("margin_top")) + 166.0 if safe_margin != null else 166.0
	if tick_panel != null and tick_panel.size.y > 0.0:
		return maxf(fallback, tick_panel.global_position.y + tick_panel.size.y)
	return fallback


func _reposition_hud_overlays() -> void:
	var top_b := _get_top_hud_bottom()
	var bot_p := float(safe_margin.get_theme_constant("margin_bottom")) + 56.0 if safe_margin != null else 56.0
	if land_legend != null:
		land_legend.position = Vector2(16.0, top_b + 6.0)
	if era_banner != null:
		era_banner.position = Vector2(12.0, top_b + 6.0)
	if world != null:
		world.adjust_camera_offset(top_b, bot_p)


func _apply_language_direction() -> void:
	var dir := Control.LAYOUT_DIRECTION_RTL if i18n.is_rtl() else Control.LAYOUT_DIRECTION_LTR
	ui_root.layout_direction = dir
	sheet_root.layout_direction = dir
	modal_root.layout_direction = dir
	if world:
		world.is_rtl_ui = i18n.is_rtl()
	_rebuild_start_overlay()
	_rebuild_land_legend()
	_refresh_hud()


func _on_toggle_lang() -> void:
	i18n.toggle_lang()
	_apply_language_direction()
	if world:
		world.queue_redraw()


func _rebuild_land_legend() -> void:
	_clear_children(land_legend)
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 8)
	land_legend.add_child(hb)
	for entry in [
		{"c": GOOD_GREEN, "k": "legend_cheap"},
		{"c": AMBER_BORDER, "k": "legend_mid"},
		{"c": BAD_RED, "k": "legend_high"}
	]:
		var dot := ColorRect.new()
		dot.color = entry["c"]
		dot.custom_minimum_size = Vector2(10, 10)
		dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		hb.add_child(dot)
		var l := Label.new()
		l.text = i18n.t(entry["k"])
		_style_label(l, 12, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
		hb.add_child(l)


func _show_toast(msg: String) -> void:
	toast_label.text = msg
	toast_label.visible = true
	toast_timer = 3.2


func _refresh_hud() -> void:
	btn_era_pill.text = i18n.t("hud_era_short") + str(core.era)
	if core.can_advance_era():
		btn_era_pill.add_theme_stylebox_override("normal", _make_style(Color("#F59E0B"), Color.WHITE, 10, 2, 2))
		btn_era_pill.add_theme_color_override("font_color", Color("#0F172A"))
	else:
		btn_era_pill.add_theme_stylebox_override("normal", _make_style(Color("#D97706"), Color("#FDE68A"), 10, 1, 2))
		btn_era_pill.add_theme_color_override("font_color", Color.WHITE)

	lbl_date_ap.text = "%s·%d%s\nAP %d/%d" % [i18n.fmt_quarter(core.get_year(), core.get_quarter()), core.age, ("س" if i18n.is_rtl() else "y"), core.ap, core.ap_max]
	btn_corp.text = "%s\n%s" % [i18n.t("hud_corp"), EconomyCore.fmt_money(core.company_cash)]
	btn_corp.add_theme_color_override("font_color", Color("#FCA5A5") if core.company_cash < 0 else Color("#34D399"))
	btn_pers.text = "%s\n%s" % [i18n.t("hud_pers"), EconomyCore.fmt_money(core.personal_cash)]
	btn_lang_hud.text = i18n.t("btn_lang_toggle")
	btn_log.text = i18n.t("hud_log")

	btn_dock_land.text = i18n.t("dock_land")
	btn_dock_build.text = i18n.t("dock_build")
	btn_dock_tenders.text = i18n.t("dock_tenders") + ("!" if not core.vo_pending.is_empty() else "")
	var has_sh := _has_supply_shortage()
	btn_dock_supply.text = i18n.t("dock_supply") + ("!" if has_sh else (" •" if core.market_deal_res != "" else ""))
	btn_dock_supply.add_theme_stylebox_override("normal", _make_style(Color("#B45309") if has_sh else Color("#1E293B"), Color("#FDE68A") if has_sh else Color("#334155"), 8, 1, 4))
	btn_dock_era.text = i18n.t("dock_era") + (" •" if core.can_advance_era() else "")
	btn_dock_next.text = i18n.t("dock_next_q") + " " + i18n.arrow_next()

	var ratio := clampf(float(core.energy) / 100.0, 0.0, 1.0)
	energy_bar.anchor_right = ratio
	energy_bar.color = GOOD_GREEN if core.energy >= 55 else (AMBER_BORDER if core.energy >= 30 else BAD_RED)

	# M1: Update Campaign Objective, Speed buttons, Advisors badge, Wealth clarity & Live Market Ticker
	if btn_objective:
		var obj := core.get_current_objective()
		btn_objective.text = "%s %d/%d: %s" % [i18n.t("lbl_objective"), int(obj["step"]), int(obj["total"]), i18n.pick(obj, "text")]
	if btn_advisors:
		var ap_cnt := core.get_pending_advisor_count()
		btn_advisors.text = "%s (%d)" % [i18n.t("btn_team"), ap_cnt] if ap_cnt > 0 else i18n.t("btn_team")
		btn_advisors.add_theme_stylebox_override("normal", _make_style(AMBER_BG if ap_cnt > 0 else SURFACE_INSET, AMBER_BORDER if ap_cnt > 0 else BORDER_WARM, 6, 1, 2))
		btn_advisors.add_theme_color_override("font_color", AMBER_INK if ap_cnt > 0 else INK_DARK)
	if btn_chase_cam:
		var chasing := (world != null and world.chase_camera_enabled)
		btn_chase_cam.text = i18n.t("btn_chase_cam")
		btn_chase_cam.add_theme_stylebox_override("normal", _make_style(PRIMARY_TEAL if chasing else SURFACE_INSET, PRIMARY_TEAL if chasing else BORDER_WARM, 6, 1, 2))
		btn_chase_cam.add_theme_color_override("font_color", Color.WHITE if chasing else INK_DARK)
	if lbl_wealth:
		var eq_w := core.compute_net_equity()
		var pend_w := core.get_pending_receivables_total()
		var gr_w := int(core.get_contractor_grade()["grade"])
		var gr_lbl := ("فئة %d" if i18n.is_rtl() else "G%d") % gr_w
		lbl_wealth.text = "%s: %s · %s: %s · %s" % [i18n.t("lbl_wealth_equity"), I18n.bidi_ltr(EconomyCore.fmt_money(eq_w)), i18n.t("lbl_wealth_pending"), I18n.bidi_ltr(EconomyCore.fmt_money(pend_w)), gr_lbl]
	if btn_claim_hud:
		if not core.claimable_ipcs.is_empty():
			var amt_c := int(core.claimable_ipcs[0].get("amount", 0))
			btn_claim_hud.text = "%s %s" % [i18n.t("btn_claim_hud"), I18n.bidi_ltr("+" + EconomyCore.fmt_money(amt_c))]
			btn_claim_hud.visible = true
		else:
			btn_claim_hud.visible = false
	_refresh_speed_buttons()
	if lbl_ticker:
		lbl_ticker.text = core.get_market_ticker_text(i18n.is_rtl())
	_reposition_hud_overlays()


func _on_toggle_chase_cam() -> void:
	if world == null:
		return
	var on := world.toggle_chase_camera()
	if sfx:
		sfx.play_click()
	_show_toast(i18n.t("toast_chase_on" if on else "toast_chase_off"))
	_refresh_hud()


func _on_claim_ipc(ipc_id: int = -1) -> void:
	var res := core.claim_ipc(ipc_id)
	if bool(res.get("ok", false)):
		if sfx:
			sfx.play_coin()
		if world:
			var cx := float(res.get("x", 6))
			var cy := float(res.get("y", 6))
			world.trigger_coin_fx(cx, cy)
			world.spawn_floating_text(cx, cy, "+" + EconomyCore.fmt_money(int(res.get("amount", 0))), GOOD_GREEN)
			world.queue_redraw()
		_show_toast(i18n.pick(res, "msg"))
		core.save_game_file()
		_refresh_hud()
		if tenders_sheet and tenders_sheet.visible:
			_open_tenders_sheet()
	else:
		_show_toast(i18n.pick(res, "msg"))


func _set_sim_speed(v: int) -> void:
	sim_speed = v
	if v == 0:
		_show_toast(i18n.t("spd_pause"))
	_refresh_speed_buttons()


func _refresh_speed_buttons() -> void:
	for k in spd_buttons.keys():
		var sb: Button = spd_buttons[k]
		var active: bool = (int(k) == sim_speed)
		var bg := (AMBER_BORDER if int(k) == 0 else PRIMARY_TEAL) if active else SURFACE_INSET
		var fg := Color.WHITE if active else INK_DARK
		sb.add_theme_stylebox_override("normal", _make_style(bg, BORDER_WARM, 6, 1, 2))
		sb.add_theme_color_override("font_color", fg)


func _on_objective_pressed() -> void:
	var act := str(core.get_current_objective().get("action", "tenders"))
	if act == "buy_land":
		_enter_mode("buy_land")
	elif act == "build":
		_open_build_palette()
	elif act == "supply":
		_open_supply_sheet()
	elif act == "era":
		_open_era_sheet()
	else:
		_open_tenders_sheet()


func _hide_sheets() -> void:
	for s in [tile_inspector, build_palette, tenders_sheet, supply_sheet, treasury_sheet, advisors_sheet, era_sheet, weekly_report, notebook_drawer]:
		if s:
			s.visible = false
	sheet_scrim.visible = false
	if world and world.mode == "build":
		world.mode = "inspect"
		world.ghost_building_id = ""
		world.queue_redraw()


func _hide_modals() -> void:
	for m in [note_dialog, theory_dialog, marriage_dialog, quarter_dialog]:
		if m:
			m.visible = false
	modal_scrim.visible = false


func _enter_mode(m: String) -> void:
	_hide_sheets()
	if world.mode == m:
		world.mode = "inspect"
		land_legend.visible = false
	else:
		world.mode = m
		land_legend.visible = (m == "buy_land")
		_reposition_hud_overlays()
	world.queue_redraw()


func _on_tile_tapped(tx: int, ty: int) -> void:
	if world.mode == "build":
		pending_build_tile = Vector2i(tx, ty)
		_refresh_build_palette_bar()
		return
	for ci in core.claimable_ipcs:
		if int(ci.get("x", -1)) == tx and int(ci.get("y", -1)) == ty:
			_on_claim_ipc(int(ci.get("id", -1)))
			return
	inspected_tile = Vector2i(tx, ty)
	var t := core.get_tile(tx, ty)
	if str(t.get("zone", "")) == "S":
		tenders_tab = "available"
		for s in core.sites:
			if int(s["x"]) == tx and int(s["y"]) == ty:
				tenders_tab = "active"
		_open_tenders_sheet()
		return
	_open_tile_inspector(tx, ty)


func _make_sheet_header(parent: VBoxContainer, title_txt: String) -> void:
	var h := HBoxContainer.new()
	parent.add_child(h)
	var lbl := Label.new()
	lbl.text = title_txt
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_style_label(lbl, 16, INK_DARK)
	h.add_child(lbl)
	var xbtn := _make_button("×", SURFACE_INSET, INK_DARK, 44, 16)
	xbtn.custom_minimum_size = Vector2(44, 44)
	xbtn.pressed.connect(_hide_sheets)
	h.add_child(xbtn)


func _open_tile_inspector(tx: int, ty: int) -> void:
	_hide_sheets()
	sheet_scrim.visible = true
	tile_inspector.visible = true
	_clear_children(tile_inspector)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	tile_inspector.add_child(vb)

	var t := core.get_tile(tx, ty)
	var tier := int(t.get("land_tier", 0))
	var b_id := str(t.get("building", ""))
	var owner_s := str(t.get("owner", ""))
	var owned := (owner_s == "player")
	var bdefs: Dictionary = core.config.get("buildings", {})

	var title_txt := "(%d,%d)" % [tx, ty]
	if b_id != "" and bdefs.has(b_id):
		title_txt = i18n.pick(bdefs[b_id], "name") + " (L%d)" % int(t["level"])
	elif tier >= 1:
		var tdef: Dictionary = core.config.get("land_tiers", {}).get(str(tier), {})
		title_txt = "T%d · %s" % [tier, i18n.pick(tdef, "name")]
	_make_sheet_header(vb, title_txt)

	if owner_s == "sold":
		var sl := Label.new()
		sl.text = i18n.t("lbl_sold_landmark")
		sl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		sl.add_theme_stylebox_override("normal", _make_style(Color("#DCFCE7"), GOOD_GREEN, 10, 1, 8))
		_style_label(sl, 13, GOOD_GREEN, HORIZONTAL_ALIGNMENT_CENTER)
		vb.add_child(sl)
		return

	if not owned and tier >= 1:
		var lp := core.get_land_price(tx, ty)
		var p := int(lp.get("price", 0))
		var ratio := int(round(100.0 * float(p) / maxf(1.0, float(core.company_cash))))
		var info := Label.new()
		info.text = "%s (%d%% %s)" % [EconomyCore.fmt_money(p), ratio, i18n.t("hud_corp")]
		if bool(lp.get("discounted", false)):
			info.text += " · −30%!"
		_style_label(info, 13, INK_BODY)
		vb.add_child(info)

		var btn_buy := _make_button(i18n.t("btn_buy_land") + " • " + EconomyCore.fmt_money(p) if bool(lp["ok"]) else i18n.pick(lp, "reason"), PRIMARY_TEAL if bool(lp["ok"]) else Color("#CBD5E1"), Color.WHITE if bool(lp["ok"]) else INK_DARK, 48, 13)
		btn_buy.disabled = not bool(lp["ok"])
		btn_buy.pressed.connect(func():
			var res := core.buy_land(tx, ty)
			_show_toast(i18n.pick(res, "msg"))
			core.save_game_file()
			_refresh_hud()
			_hide_sheets()
			world.queue_redraw()
		)
		vb.add_child(btn_buy)
	elif owned and b_id == "":
		var btn_b := _make_button(i18n.t("dock_build"), PRIMARY_TEAL, Color.WHITE, 46, 13)
		btn_b.pressed.connect(func():
			pending_build_tile = Vector2i(tx, ty)
			_open_build_palette()
		)
		vb.add_child(btn_b)
		var btn_s := _make_button(i18n.t("btn_sell_land"), SURFACE_INSET, BAD_RED, 44, 13)
		btn_s.pressed.connect(func():
			var res := core.sell_unbuilt_land(tx, ty)
			_show_toast(i18n.pick(res, "msg"))
			core.save_game_file()
			_refresh_hud()
			_hide_sheets()
			world.queue_redraw()
		)
		vb.add_child(btn_s)
	elif owned and b_id != "":
		for n in core.preview_adjacency(b_id, int(t["level"]), tx, ty):
			var nl := Label.new()
			nl.text = ("+ " if n["good"] else "! ") + i18n.pick(n, "text")
			_style_label(nl, 12, GOOD_GREEN if n["good"] else BAD_RED)
			vb.add_child(nl)
		var uchk := core.can_upgrade_tile(tx, ty)
		var utxt := (i18n.t("btn_upgrade") + " • " + EconomyCore.fmt_money(int(uchk["cost"]))) if bool(uchk["ok"]) else i18n.pick(uchk, "reason")
		var btn_u := _make_button(utxt, PRIMARY_TEAL if bool(uchk["ok"]) else SURFACE_INSET, Color.WHITE if bool(uchk["ok"]) else INK_MUTED, 46, 13)
		btn_u.disabled = not bool(uchk["ok"])
		btn_u.pressed.connect(func():
			var res := core.upgrade_tile(tx, ty)
			_show_toast(i18n.pick(res, "msg"))
			core.save_game_file()
			_refresh_hud()
			_hide_sheets()
			if bool(res.get("ok", false)) and world:
				if sfx:
					sfx.play_build()
				world.trigger_build_fx(tx, ty)
			world.queue_redraw()
		)
		vb.add_child(btn_u)
		if b_id == "apartment":
			var btn_r := _make_button(i18n.t("btn_rest") + " (5K)", AMBER_BG, AMBER_INK, 44, 13)
			btn_r.pressed.connect(func():
				var res := core.rest_action()
				_show_toast(i18n.pick(res, "msg"))
				core.save_game_file()
				_refresh_hud()
				_hide_sheets()
			)
			vb.add_child(btn_r)
			var btn_inj := _make_button(i18n.t("btn_inject_10k"), PRIMARY_TEAL if core.personal_cash >= 100000 else SURFACE_INSET, Color.WHITE if core.personal_cash >= 100000 else INK_MUTED, 44, 12)
			btn_inj.disabled = core.personal_cash < 100000
			btn_inj.pressed.connect(func():
				var ri := core.inject_owner_equity(100000)
				_show_toast(i18n.pick(ri, "msg"))
				core.save_game_file()
				_refresh_hud()
				_hide_sheets()
			)
			vb.add_child(btn_inj)
		elif b_id == "warehouse" and int(t.get("build_turns_left", 0)) == 0:
			var btn_sup := _make_button(i18n.t("supply_title") if i18n.is_rtl() else "Open Yard & Supply", TEAL_BG, TEAL_TEXT, 44, 12)
			btn_sup.pressed.connect(func(): _open_supply_sheet())
			vb.add_child(btn_sup)
		if b_id != "hq" and b_id != "apartment":
			var sq := core.get_property_sale_quote(tx, ty)
			var is_dev := bool(sq.get("is_dev", false))
			var sp_amt := int(sq.get("sale_price", 0))
			var sp_prof := int(sq.get("profit", 0))
			if is_dev:
				var q_lbl := Label.new()
				q_lbl.text = "%s: %s · %s: %s%s" % [i18n.t("lbl_dev_quote"), EconomyCore.fmt_money(sp_amt), i18n.t("lbl_dev_profit"), ("+" if sp_prof >= 0 else ""), EconomyCore.fmt_money(sp_prof)]
				q_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(q_lbl, 12, GOOD_GREEN if sp_prof >= 0 else BAD_RED)
				vb.add_child(q_lbl)
			var btn_sp_txt := ("%s • %s" % [i18n.t("btn_sell_profit") if (is_dev and sp_prof > 0) else i18n.t("btn_sell_prop"), EconomyCore.fmt_money(sp_amt)])
			var btn_sp := _make_button(btn_sp_txt, GOOD_GREEN if (is_dev and sp_prof > 0) else SURFACE_INSET, Color.WHITE if (is_dev and sp_prof > 0) else BAD_RED, 46, 12)
			btn_sp.pressed.connect(func():
				var rs := core.sell_property(tx, ty)
				if bool(rs.get("ok", false)) and world:
					if sfx:
						sfx.play_coin()
					world.trigger_coin_fx(float(tx), float(ty))
				_show_toast(i18n.pick(rs, "msg"))
				core.save_game_file()
				_refresh_hud()
				_hide_sheets()
				world.queue_redraw()
			)
			vb.add_child(btn_sp)


func _open_build_palette() -> void:
	_hide_sheets()
	land_legend.visible = false
	world.mode = "build"
	build_palette.visible = true
	if active_build_id == "":
		active_build_id = "warehouse"
	world.ghost_building_id = active_build_id
	_refresh_build_palette_bar()
	world.queue_redraw()


func _refresh_build_palette_bar() -> void:
	_clear_children(build_palette)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	build_palette.add_child(vb)

	var top_r := HBoxContainer.new()
	top_r.add_theme_constant_override("separation", 6)
	vb.add_child(top_r)

	var chk := core.can_place_building(active_build_id, pending_build_tile.x, pending_build_tile.y) if pending_build_tile.x >= 0 else {"ok": false, "reason_ar": "اضغط على أرض فارغة مملوكة", "reason_en": "Tap an owned empty plot"}
	var btn_ok := _make_button(i18n.t("btn_confirm_build") if bool(chk["ok"]) else i18n.pick(chk, "reason"), PRIMARY_TEAL if bool(chk["ok"]) else SURFACE_INSET, Color.WHITE if bool(chk["ok"]) else INK_MUTED, 44, 12)
	btn_ok.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_ok.clip_text = true
	btn_ok.disabled = not bool(chk["ok"])
	btn_ok.pressed.connect(func():
		var built_pos := pending_build_tile
		var res := core.build_on_tile(active_build_id, built_pos.x, built_pos.y)
		_show_toast(i18n.pick(res, "msg"))
		core.save_game_file()
		_refresh_hud()
		_hide_sheets()
		if bool(res.get("ok", false)) and built_pos.x >= 0:
			if sfx:
				sfx.play_build()
			world.center_on_tile(float(built_pos.x), float(built_pos.y))
			world.trigger_build_fx(built_pos.x, built_pos.y)
		elif sfx:
			sfx.play_warn()
		world.queue_redraw()
	)
	top_r.add_child(btn_ok)

	var btn_c := _make_button(i18n.t("btn_cancel"), SURFACE_INSET, INK_DARK, 44, 13)
	btn_c.custom_minimum_size = Vector2(72, 44)
	btn_c.pressed.connect(_hide_sheets)
	top_r.add_child(btn_c)

	var grid := GridContainer.new()
	grid.name = "BuildPaletteGrid"
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	vb.add_child(grid)
	var bdefs: Dictionary = core.config.get("buildings", {})
	for b_id in ["res_building", "comm_tower", "warehouse", "sales_office"]:
		var bdef: Dictionary = bdefs[b_id]
		var locked: bool = (b_id == "comm_tower" and core.era < 2 and int(core.get_contractor_grade()["grade"]) > 4)
		var sel: bool = (b_id == active_build_id)
		var cost_lbl := EconomyCore.fmt_money(int(bdef["costs"][0]))
		var tag := cost_lbl
		if b_id == "comm_tower":
			if locked:
				tag = "عصر 2 / فئة 4 · أرض T2+" if i18n.is_rtl() else "Era 2 / G4 · T2+ Land"
			else:
				tag = ("%s · أرض T2+" if i18n.is_rtl() else "%s · T2+ Land") % cost_lbl
		elif b_id == "res_building":
			tag = ("%s · 1 حديد + 1 تشطيب" if i18n.is_rtl() else "%s · 1 Steel + 1 Finish") % cost_lbl
		var txt := "%s\n%s" % [i18n.pick(bdef, "name"), tag]
		var b := _make_button(txt, AMBER_BG if sel else SURFACE_INSET, AMBER_INK if sel else (INK_MUTED if locked else INK_DARK), 52, 12)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.clip_text = true
		b.pressed.connect(func():
			active_build_id = b_id
			world.ghost_building_id = b_id
			_refresh_build_palette_bar()
			world.queue_redraw()
		)
		grid.add_child(b)


func _open_tenders_sheet() -> void:
	_hide_sheets()
	land_legend.visible = false
	sheet_scrim.visible = true
	tenders_sheet.visible = true
	_clear_children(tenders_sheet)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	tenders_sheet.add_child(vb)

	_make_sheet_header(vb, "%s (%s %d/%d)" % [i18n.t("tenders_title"), i18n.t("lbl_slots"), core.get_effective_occupied_slots(), core.get_max_parallel_sites()])

	# M1: Dynamic Contractor Grade Banner (5 -> 1)
	var cg := core.get_contractor_grade()
	var g_card := PanelContainer.new()
	g_card.add_theme_stylebox_override("panel", _make_style(AMBER_BG, AMBER_BORDER, 10, 1, 6))
	vb.add_child(g_card)
	var g_lbl := Label.new()
	var g_head := "%s: %s %d · %s (×%.2f)" % [i18n.t("lbl_grade"), i18n.t("lbl_grade_short"), int(cg["grade"]), i18n.pick(cg, "name"), float(cg["scale_mul"])]
	if int(cg["grade"]) > 1:
		var next_s := ("%d مشاريع · %s حقوق" % [int(cg["next_sites"]), EconomyCore.fmt_money(int(cg["next_equity"]))]) if i18n.is_rtl() else ("%d sites · %s eq" % [int(cg["next_sites"]), EconomyCore.fmt_money(int(cg["next_equity"]))])
		g_head += " | " + (("%s %d: %s" % [i18n.t("lbl_grade_short"), int(cg["grade"]) - 1, next_s]))
	g_lbl.text = g_head
	g_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(g_lbl, 11, AMBER_INK, HORIZONTAL_ALIGNMENT_CENTER)
	g_card.add_child(g_lbl)

	if core.overtrading_active:
		var ow := Label.new()
		ow.text = i18n.t("lbl_overtrading_warn")
		ow.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		ow.add_theme_stylebox_override("normal", _make_style(Color("#FEE2E2"), BAD_RED, 8, 1, 6))
		_style_label(ow, 12, BAD_RED)
		vb.add_child(ow)

	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 6)
	vb.add_child(tabs)
	var b_av := _make_button(i18n.t("tab_available"), INK_DARK if tenders_tab == "available" else SURFACE_INSET, BG_CREAM if tenders_tab == "available" else INK_DARK, 44, 12)
	b_av.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_av.pressed.connect(func(): tenders_tab = "available"; _open_tenders_sheet())
	tabs.add_child(b_av)
	var b_ac := _make_button(i18n.t("tab_active") + " (%d)" % core.sites.size(), INK_DARK if tenders_tab == "active" else SURFACE_INSET, BG_CREAM if tenders_tab == "active" else INK_DARK, 44, 12)
	b_ac.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_ac.pressed.connect(func(): tenders_tab = "active"; _open_tenders_sheet())
	tabs.add_child(b_ac)

	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(0, 320)
	vb.add_child(scroll)
	var list_v := VBoxContainer.new()
	list_v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list_v.add_theme_constant_override("separation", 8)
	scroll.add_child(list_v)

	if tenders_tab == "available":
		# M2-B Live Bid Negotiation: Advance Payment Terms (15% / 22% / 30%)
		var adv_card := PanelContainer.new()
		adv_card.add_theme_stylebox_override("panel", _make_style(SURFACE_INSET, BORDER_WARM, 10, 1, 6))
		list_v.add_child(adv_card)
		var adv_v := VBoxContainer.new()
		adv_v.add_theme_constant_override("separation", 4)
		adv_card.add_child(adv_v)
		var adv_lbl := Label.new()
		adv_lbl.text = "%s: %d%%" % [i18n.t("lbl_adv_negotiate"), selected_adv_pct]
		_style_label(adv_lbl, 11, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
		adv_v.add_child(adv_lbl)
		var adv_r := HBoxContainer.new()
		adv_r.add_theme_constant_override("separation", 4)
		adv_v.add_child(adv_r)
		for ap_opt in [15, 22, 30]:
			var ap_val: int = int(ap_opt)
			var sel_ap := (selected_adv_pct == ap_val)
			var ap_txt := ("15% قياسي" if ap_val == 15 else ("22% (−5% فوز)" if ap_val == 22 else "30% (−11% فوز)")) if i18n.is_rtl() else ("15% Std" if ap_val == 15 else ("22% (-5% win)" if ap_val == 22 else "30% (-11% win)"))
			var ab := _make_button(ap_txt, PRIMARY_TEAL if sel_ap else CARD_WHITE, Color.WHITE if sel_ap else INK_DARK, 36, 11)
			ab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			ab.pressed.connect(func():
				selected_adv_pct = ap_val
				if sfx:
					sfx.play_click()
				_open_tenders_sheet()
			)
			adv_r.add_child(ab)

		var b_qj := _make_button(i18n.t("btn_quick_job"), AMBER_BG if (not core.quick_job_done_this_q and core.ap >= 1) else SURFACE_INSET, AMBER_INK if (not core.quick_job_done_this_q and core.ap >= 1) else INK_MUTED, 40, 11)
		b_qj.disabled = core.quick_job_done_this_q or core.ap < 1
		b_qj.pressed.connect(func():
			var rqj := core.run_quick_job_action()
			_show_toast(i18n.pick(rqj, "msg"))
			core.save_game_file()
			_refresh_hud()
			_open_tenders_sheet()
		)
		list_v.add_child(b_qj)
		if core.pending_bids.size() >= 1:
			var b_bk := _make_button(i18n.t("btn_backup_bid_on" if backup_bid_mode else "btn_backup_bid_off"), PRIMARY_TEAL if backup_bid_mode else SURFACE_INSET, Color.WHITE if backup_bid_mode else INK_DARK, 38, 11)
			b_bk.pressed.connect(func():
				backup_bid_mode = not backup_bid_mode
				_open_tenders_sheet()
			)
			list_v.add_child(b_bk)
		else:
			backup_bid_mode = false
		for item in core.get_available_tenders(selected_adv_pct):
			var td: Dictionary = item["def"]
			var sid := str(item["id"])
			var card := PanelContainer.new()
			card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, BORDER_WARM, 12, 1, 10))
			list_v.add_child(card)
			var cv := VBoxContainer.new()
			cv.add_theme_constant_override("separation", 6)
			card.add_child(cv)

			var r1 := HBoxContainer.new()
			cv.add_child(r1)
			var title := Label.new()
			title.text = "%s · %s" % [sid, i18n.pick(td, "name")]
			title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(title, 13, INK_DARK)
			r1.add_child(title)
			var bfoc := _make_button(i18n.t("btn_focus_map"), TEAL_BG, TEAL_TEXT, 44, 11)
			bfoc.pressed.connect(func():
				_hide_sheets()
				world.center_on_tile(float(td["x"]), float(td["y"]), 0.68)
			)
			r1.add_child(bfoc)

			var meta := Label.new()
			var v_eff := int(item.get("v_ref_eff", int(td["v_ref"])))
			var bb := int(round(float(v_eff) * float(td["bid_bond_rate"])))
			var cash_n := int(item.get("cash_needed", bb))
			var est_cost := int(item.get("direct_cost", int(round(float(v_eff) * 0.81))))
			var net_prof := int(item.get("gross_profit", v_eff - est_cost))
			var mg_pct := int(item.get("margin_pct", 19))
			meta.text = "%s: %s · %s: %dQ · %s: %s" % [i18n.t("lbl_contract"), EconomyCore.fmt_money(v_eff), i18n.t("lbl_duration"), int(td["duration_q"]), i18n.t("lbl_req_cash"), EconomyCore.fmt_money(cash_n)]
			meta.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(meta, 12, INK_MUTED)
			cv.add_child(meta)

			var pnl_l := Label.new()
			var prep_c := int(td.get("bid_prep_cost", 0))
			var prep_s := (" · %s: %s" % [i18n.t("lbl_bid_prep"), I18n.bidi_ltr(EconomyCore.fmt_money(prep_c))]) if prep_c > 0 else ""
			pnl_l.text = "%s: %s · %s: %s%s" % [i18n.t("lbl_est_cost"), I18n.bidi_ltr(EconomyCore.fmt_money(est_cost)), i18n.t("lbl_net_profit"), I18n.bidi_ltr("+%s (+%d%%)" % [EconomyCore.fmt_money(net_prof), mg_pct]), prep_s]
			pnl_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(pnl_l, 12, GOOD_GREEN)
			cv.add_child(pnl_l)

			var fit_key := str(item.get("fit", "good"))
			var cr_val := str(item.get("client_rating", "B"))
			var cr_col := GOOD_GREEN if cr_val == "A" else (AMBER_INK if cr_val == "B" else BAD_RED)
			var fit_lbl := Label.new()
			var del_txt := ("مقدمة %d%% · LG %s" if i18n.is_rtl() else "%d%% adv · LG %s") % [selected_adv_pct, EconomyCore.fmt_money(int(item.get("lg_total", bb)))]
			fit_lbl.text = "%s · %s: %s · %s" % [i18n.t("lbl_fit_" + fit_key), i18n.t("lbl_client_rating"), cr_val, del_txt]
			var fit_col := GOOD_GREEN if fit_key == "good" else (AMBER_INK if fit_key == "tight" else BAD_RED)
			_style_label(fit_lbl, 11, fit_col if fit_key == "high" else cr_col)
			cv.add_child(fit_lbl)

			var ph_list: Array = td.get("phases", [])
			if not ph_list.is_empty():
				var uniq_ph: Array = []
				for ph_item in ph_list:
					var lbl_p := i18n.t("phase_" + str(ph_item))
					if not uniq_ph.has(lbl_p):
						uniq_ph.append(lbl_p)
				var mat_l := Label.new()
				mat_l.text = "%s: %s" % [i18n.t("lbl_project_mats"), " · ".join(uniq_ph)]
				mat_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(mat_l, 11, TEAL_TEXT)
				cv.add_child(mat_l)

			if bool(td.get("mep_subcontract", false)):
				var mep_l := Label.new()
				mep_l.text = i18n.t("lbl_mep_sub")
				mep_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(mep_l, 11, INK_MUTED)
				cv.add_child(mep_l)

			if bool(item["busy"]):
				var bl := Label.new()
				bl.text = i18n.t("lbl_pending_bid")
				_style_label(bl, 12, AMBER_INK)
				cv.add_child(bl)
			elif bool(item["locked"]):
				var ll := Label.new()
				ll.text = "Requires Era %d (or G%d) / Rep >= %d" % [int(item["min_era"]), int(item.get("unlock_grade", 5)), int(item["min_rep"])] if not i18n.is_rtl() else "يتطلب العصر %d (أو فئة %d) وسمعة %d فأعلى" % [int(item["min_era"]), int(item.get("unlock_grade", 5)), int(item["min_rep"])]
				_style_label(ll, 12, BAD_RED)
				cv.add_child(ll)
			elif int(item["cooldown"]) > 0:
				var cl := Label.new()
				cl.text = "Re-tenders next Q" if not i18n.is_rtl() else "إعادة طرح الربع القادم"
				_style_label(cl, 12, INK_MUTED)
				cv.add_child(cl)
			else:
				var br := HBoxContainer.new()
				br.add_theme_constant_override("separation", 4)
				cv.add_child(br)
				for bt in ["competitive", "balanced", "premium"]:
					var st_def: Dictionary = core.config["bid_strategies"][bt]
					var wp := int(round(core.estimate_win_prob(sid, bt, selected_adv_pct) * 100.0))
					var bt_fin := core.get_tender_financial_summary(td, v_eff, bt, selected_adv_pct)
					var mg := int(bt_fin["margin_pct"])
					var locked_bt: bool = (core.era < int(st_def["min_era"]) and core.reputation < int(st_def["min_rep"]))
					var btn_fmt := ("%s\nربح %s · فوز %s" if i18n.is_rtl() else "%s\nM %s · W %s") % [i18n.pick(st_def, "name"), I18n.bidi_ltr("%d%%" % mg), I18n.bidi_ltr("%d%%" % wp)]
					var bbtn := _make_button(btn_fmt, PRIMARY_TEAL if bt == "balanced" else SURFACE_INSET, Color.WHITE if bt == "balanced" else INK_DARK, 44, 12)
					bbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
					bbtn.disabled = locked_bt
					bbtn.pressed.connect(func():
						var res := core.submit_bid(sid, bt, backup_bid_mode, selected_adv_pct)
						if sfx:
							if bool(res.get("ok", false)): sfx.play_click()
							else: sfx.play_warn()
						_show_toast(i18n.pick(res, "msg"))
						core.save_game_file()
						_refresh_hud()
						_open_tenders_sheet()
						world.queue_redraw()
					)
					br.add_child(bbtn)
	else:
		if not core.vo_pending.is_empty():
			var vcard := PanelContainer.new()
			vcard.add_theme_stylebox_override("panel", _make_style(AMBER_BG, AMBER_BORDER, 12, 2, 10))
			list_v.add_child(vcard)
			var vv := VBoxContainer.new()
			vcard.add_child(vv)
			var vl := Label.new()
			vl.text = "%s: %s (%s)" % [i18n.t("lbl_vo_pending"), str(core.vo_pending["site_id"]), EconomyCore.fmt_money(int(core.vo_pending["value"]))]
			_style_label(vl, 13, AMBER_INK)
			vv.add_child(vl)
			var vr := HBoxContainer.new()
			vr.add_theme_constant_override("separation", 6)
			vv.add_child(vr)
			var b_acc := _make_button(i18n.t("btn_accept"), GOOD_GREEN, Color.WHITE, 44, 12)
			b_acc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_acc.pressed.connect(func():
				var r := core.resolve_vo_decision(true)
				_show_toast(i18n.pick(r, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_tenders_sheet()
			)
			vr.add_child(b_acc)
			var b_rej := _make_button(i18n.t("btn_reject"), BAD_RED, Color.WHITE, 44, 12)
			b_rej.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_rej.pressed.connect(func():
				var r := core.resolve_vo_decision(false)
				_show_toast(i18n.pick(r, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_tenders_sheet()
			)
			vr.add_child(b_rej)

		var transit_cash := core.get_pending_receivables_total()
		var tr_card := Label.new()
		tr_card.text = "%s: %s · %s: %s" % [i18n.t("lbl_in_transit_cash"), EconomyCore.fmt_money(transit_cash), i18n.t("lbl_lg"), EconomyCore.fmt_money(core.lg_restricted_cash)]
		tr_card.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		tr_card.add_theme_stylebox_override("normal", _make_style(SURFACE_INSET, BORDER_WARM, 8, 1, 6))
		_style_label(tr_card, 11, TEAL_TEXT, HORIZONTAL_ALIGNMENT_CENTER)
		list_v.add_child(tr_card)

		for ci in core.claimable_ipcs:
			var ci_id := int(ci.get("id", -1))
			var ci_amt := int(ci.get("amount", 0))
			var ci_card := PanelContainer.new()
			ci_card.add_theme_stylebox_override("panel", _make_style(AMBER_BG, AMBER_BORDER, 10, 2, 8))
			list_v.add_child(ci_card)
			var ci_v := VBoxContainer.new()
			ci_v.add_theme_constant_override("separation", 4)
			ci_card.add_child(ci_v)
			var ci_lbl := Label.new()
			ci_lbl.text = "%s · +%s (%s − %s − %s)" % [i18n.pick(ci, "label"), EconomyCore.fmt_money(ci_amt), EconomyCore.fmt_money(int(ci.get("gross", ci_amt))), EconomyCore.fmt_money(int(ci.get("adv_cut", 0))), EconomyCore.fmt_money(int(ci.get("ret_cut", 0)))]
			ci_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(ci_lbl, 11, AMBER_INK)
			ci_v.add_child(ci_lbl)
			var b_clm := _make_button("%s +%s" % [i18n.t("btn_claim_hud"), EconomyCore.fmt_money(ci_amt)], Color("#F59E0B"), Color("#0F172A"), 40, 12)
			b_clm.pressed.connect(func(): _on_claim_ipc(ci_id))
			ci_v.add_child(b_clm)

		if core.sites.is_empty():
			var el := Label.new()
			el.text = i18n.t("lbl_no_active")
			el.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(el, 13, INK_MUTED, HORIZONTAL_ALIGNMENT_CENTER)
			list_v.add_child(el)
		for s in core.sites:
			var sc := PanelContainer.new()
			sc.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, BORDER_WARM, 12, 1, 10))
			list_v.add_child(sc)
			var sv := VBoxContainer.new()
			sv.add_theme_constant_override("separation", 4)
			sc.add_child(sv)
			var st := Label.new()
			st.text = "%s · %s (%d%% · Q%d/%d)" % [str(s["id"]), i18n.pick(s, "name"), int(s["progress"]), int(s["turns_active"]), int(s["duration_q"])]
			st.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(st, 13, INK_DARK)
			sv.add_child(st)
			var sm := Label.new()
			sm.text = "%s: %s · IPC %d/%d" % [i18n.t("lbl_lg_locked"), EconomyCore.fmt_money(int(s["lg_locked"])), int(s["ipcs_issued"]), int(s["ipc_count"])]
			_style_label(sm, 12, INK_MUTED)
			sv.add_child(sm)
			var ph_now := core.get_site_phase(s)
			var u_req_s := core.units_required(s)
			var u_alc_s := core.get_site_allocated_qty(s)
			var phl := Label.new()
			phl.text = "%s: %s · %s %d (%s %d/%d)" % [i18n.t("lbl_phase_now"), i18n.t("phase_" + ph_now), i18n.t("lbl_need_q"), u_req_s, i18n.t("lbl_allocated"), u_alc_s, u_req_s]
			phl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(phl, 12, TEAL_TEXT)
			sv.add_child(phl)
			# M1.5: MEP/ELV Subcontractor package selector (electrical, HVAC, plumbing, fire, CCTV)
			var cur_sub := str(s.get("subcontractor_tier", "standard"))
			var sub_lbl := Label.new()
			sub_lbl.text = i18n.t("lbl_sub_title")
			_style_label(sub_lbl, 11, INK_MUTED)
			sv.add_child(sub_lbl)
			var sub_r := HBoxContainer.new()
			sub_r.add_theme_constant_override("separation", 4)
			sv.add_child(sub_r)
			var sid_cap := str(s["id"])
			var sub_locked := int(s.get("turns_active", 0)) >= 1
			for st_id in ["budget", "standard", "premium"]:
				var tier_cap: String = str(st_id)
				var is_sel := (cur_sub == tier_cap)
				var sbtn := _make_button(i18n.t("sub_" + tier_cap), INK_DARK if is_sel else SURFACE_INSET, BG_CREAM if is_sel else INK_DARK, 44, 10)
				sbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				sbtn.disabled = sub_locked
				sbtn.pressed.connect(func():
					var sr := core.set_site_subcontractor(sid_cap, tier_cap)
					_show_toast(i18n.pick(sr, "msg"))
					core.save_game_file()
					_refresh_hud()
					_open_tenders_sheet()
				)
				sub_r.add_child(sbtn)
			var btn_r := HBoxContainer.new()
			btn_r.add_theme_constant_override("separation", 6)
			sv.add_child(btn_r)
			var bi := _make_button(i18n.t("btn_inspect"), PRIMARY_TEAL, Color.WHITE, 42, 12)
			bi.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			bi.pressed.connect(func():
				var r := core.inspect_site_action(str(s["id"]))
				if bool(r.get("ok", false)) and world:
					world.focus_on_tile(float(s["x"]), float(s["y"]), 2.0, 0.14)
				_show_toast(i18n.pick(r, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_tenders_sheet()
				world.queue_redraw()
			)
			btn_r.add_child(bi)
			var bdsp := _make_button(i18n.t("btn_open_dispatch"), TEAL_BG, TEAL_TEXT, 42, 11)
			bdsp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			bdsp.pressed.connect(func():
				supply_tab = "dispatch"
				_open_supply_sheet()
			)
			btn_r.add_child(bdsp)


func _has_supply_shortage() -> bool:
	var need := core.get_procurement_needs()
	for res in EconomyCore.PROC_RES:
		if int(need[res]) > core.get_stock_of(str(res)):
			return true
	return false


func _open_supply_sheet() -> void:
	## G2.1 + M1: phase-aware procurement AND site-by-site stock dispatch / IPC priority allocation.
	_hide_sheets()
	land_legend.visible = false
	sheet_scrim.visible = true
	supply_sheet.visible = true
	_clear_children(supply_sheet)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	supply_sheet.add_child(vb)
	_make_sheet_header(vb, i18n.t("supply_title"))

	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 4)
	vb.add_child(tabs)
	var b_tab_buy := _make_button(i18n.t("tab_supply_buy"), INK_DARK if supply_tab == "buy" else SURFACE_INSET, BG_CREAM if supply_tab == "buy" else INK_DARK, 38, 11)
	b_tab_buy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_tab_buy.pressed.connect(func(): supply_tab = "buy"; _open_supply_sheet())
	tabs.add_child(b_tab_buy)
	var d_cnt := (" (%d)" % core.sites.size()) if not core.sites.is_empty() else ""
	var b_tab_dsp := _make_button(i18n.t("tab_supply_dispatch") + d_cnt, INK_DARK if supply_tab == "dispatch" else SURFACE_INSET, BG_CREAM if supply_tab == "dispatch" else INK_DARK, 38, 11)
	b_tab_dsp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_tab_dsp.pressed.connect(func(): supply_tab = "dispatch"; _open_supply_sheet())
	tabs.add_child(b_tab_dsp)
	var b_tab_crd := _make_button(i18n.t("tab_supply_credit"), INK_DARK if supply_tab == "credit" else SURFACE_INSET, BG_CREAM if supply_tab == "credit" else INK_DARK, 38, 11)
	b_tab_crd.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_tab_crd.pressed.connect(func(): supply_tab = "credit"; _open_supply_sheet())
	tabs.add_child(b_tab_crd)

	if supply_tab == "credit":
		var csc := ScrollContainer.new()
		csc.custom_minimum_size = Vector2(0, 340)
		csc.size_flags_vertical = Control.SIZE_EXPAND_FILL
		vb.add_child(csc)
		var cv_box := VBoxContainer.new()
		cv_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cv_box.add_theme_constant_override("separation", 6)
		csc.add_child(cv_box)
		for res in ["structure", "finishing", "elv_systems", "equipment"]:
			var r := str(res)
			if not core.suppliers.has(r):
				continue
			var sup: Dictionary = core.suppliers[r]
			var lim := int(sup.get("credit_limit", 0))
			var used := int(sup.get("credit_used", 0))
			var avail_c := maxi(0, lim - used)
			var card := PanelContainer.new()
			card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, PRIMARY_TEAL if lim > 0 else BORDER_WARM, 12, 2 if lim > 0 else 1, 8))
			cv_box.add_child(card)
			var sv := VBoxContainer.new()
			sv.add_theme_constant_override("separation", 4)
			card.add_child(sv)
			var snm := Label.new()
			snm.text = "%s (%s)" % [i18n.pick(sup, "name"), i18n.t("phase_" + r)]
			snm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(snm, 12, INK_DARK)
			sv.add_child(snm)
			var smet := Label.new()
			smet.text = "%s: %s (%d) · %s: %s · %s: %s · %s: %s" % [
				i18n.t("lbl_sup_volume"), EconomyCore.fmt_money(int(sup.get("cum_volume", 0))), int(sup.get("tx_count", 0)),
				i18n.t("lbl_sup_limit"), EconomyCore.fmt_money(lim),
				i18n.t("lbl_sup_used"), EconomyCore.fmt_money(used),
				i18n.t("lbl_sup_avail"), EconomyCore.fmt_money(avail_c)
			]
			smet.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(smet, 11, INK_MUTED)
			sv.add_child(smet)
			var reply_txt := i18n.pick(sup, "last_reply")
			if reply_txt != "":
				var rpl := Label.new()
				rpl.text = reply_txt
				rpl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				rpl.add_theme_stylebox_override("normal", _make_style(TEAL_BG if lim > 0 else AMBER_BG, BORDER_WARM, 6, 1, 5))
				_style_label(rpl, 11, TEAL_TEXT if lim > 0 else AMBER_INK)
				sv.add_child(rpl)
			var ar := HBoxContainer.new()
			ar.add_theme_constant_override("separation", 4)
			sv.add_child(ar)
			var b_neg := _make_button(i18n.t("btn_negotiate_credit"), INK_DARK, BG_CREAM, 36, 10)
			b_neg.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_neg.pressed.connect(func():
				var rn := core.negotiate_supplier_credit(r)
				_show_toast(i18n.pick(rn, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_supply_sheet()
			)
			ar.add_child(b_neg)
			var b_bc := _make_button(i18n.t("btn_buy_credit"), PRIMARY_TEAL if avail_c >= core.get_market_price(r) else SURFACE_INSET, Color.WHITE if avail_c >= core.get_market_price(r) else INK_MUTED, 36, 10)
			b_bc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_bc.disabled = (lim <= 0 or avail_c < core.get_market_price(r))
			b_bc.pressed.connect(func():
				var rbc := core.buy_on_credit(r, 1)
				_show_toast(i18n.pick(rbc, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_supply_sheet()
			)
			ar.add_child(b_bc)
			if used > 0:
				var b_pay := _make_button(i18n.t("btn_pay_supplier"), AMBER_BORDER, Color.WHITE, 36, 10)
				b_pay.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				b_pay.disabled = core.company_cash <= 0
				b_pay.pressed.connect(func():
					var rp := core.pay_supplier_balance(r)
					_show_toast(i18n.pick(rp, "msg"))
					core.save_game_file()
					_refresh_hud()
					_open_supply_sheet()
				)
				ar.add_child(b_pay)
		return

	if supply_tab == "dispatch":
		var pool_lbl := Label.new()
		pool_lbl.text = "%s: %d · %s: %d · %s: %d · %s: %d" % [
			i18n.t("phase_equipment"), core.get_stock_of("equipment"),
			i18n.t("phase_structure"), core.get_stock_of("structure"),
			i18n.t("phase_finishing"), core.get_stock_of("finishing"),
			i18n.t("phase_elv_systems"), core.get_stock_of("elv_systems")
		]
		pool_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		pool_lbl.add_theme_stylebox_override("normal", _make_style(SURFACE_INSET, BORDER_WARM, 8, 1, 6))
		_style_label(pool_lbl, 11, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
		vb.add_child(pool_lbl)

		var dsc := ScrollContainer.new()
		dsc.custom_minimum_size = Vector2(0, 320)
		dsc.size_flags_vertical = Control.SIZE_EXPAND_FILL
		vb.add_child(dsc)
		var dv := VBoxContainer.new()
		dv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		dv.add_theme_constant_override("separation", 6)
		dsc.add_child(dv)

		if core.sites.is_empty():
			var el_d := Label.new()
			el_d.text = i18n.t("lbl_no_sites_dispatch")
			el_d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(el_d, 13, INK_MUTED, HORIZONTAL_ALIGNMENT_CENTER)
			dv.add_child(el_d)
		else:
			for s in core.sites:
				var sid := str(s["id"])
				var ph := core.get_site_phase(s)
				var u_req := core.units_required(s)
				var u_alc := core.get_site_allocated_qty(s)
				var rem := maxi(0, u_req - u_alc)
				var yard_avail := core.get_stock_of(ph)
				var ipc_info := core.get_site_next_ipc_info(s)
				var is_near := bool(ipc_info["has_next"]) and int(ipc_info["gap_pct"]) <= 25

				var sc := PanelContainer.new()
				sc.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, GOOD_GREEN if (u_alc >= u_req and u_req > 0) else (AMBER_BORDER if is_near else BORDER_WARM), 12, 2 if (is_near or (u_alc >= u_req and u_req > 0)) else 1, 8))
				dv.add_child(sc)
				var sv := VBoxContainer.new()
				sv.add_theme_constant_override("separation", 4)
				sc.add_child(sv)

				var st := Label.new()
				st.text = "%s · %s (%d%% · Q%d/%d)" % [sid, i18n.pick(s, "name"), int(s["progress"]), int(s["turns_active"]), int(s["duration_q"])]
				st.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(st, 13, INK_DARK)
				sv.add_child(st)

				if bool(ipc_info["has_next"]):
					var ipcl := Label.new()
					ipcl.text = "%s · %s #%d @ %d%% (+%s)" % [i18n.t("phase_" + ph), i18n.t("lbl_next_ipc"), int(ipc_info["idx"]), int(ipc_info["threshold"]), EconomyCore.fmt_money(int(ipc_info["net_cash"]))]
					ipcl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
					_style_label(ipcl, 11, GOOD_GREEN if is_near else TEAL_TEXT)
					sv.add_child(ipcl)

				var al_lbl := Label.new()
				al_lbl.text = "%s: %d / %d · %s: %d" % [i18n.t("lbl_allocated"), u_alc, u_req, i18n.t("lbl_stock"), yard_avail]
				if u_req > 0 and u_alc >= u_req:
					al_lbl.text += " · " + i18n.t("lbl_ready_site")
				al_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(al_lbl, 11, GOOD_GREEN if (u_alc >= u_req and u_req > 0) else (BAD_RED if rem > 0 else INK_MUTED))
				sv.add_child(al_lbl)

				var ar := HBoxContainer.new()
				ar.add_theme_constant_override("separation", 6)
				sv.add_child(ar)
				var bd := _make_button(i18n.t("btn_dispatch_one"), PRIMARY_TEAL if (rem > 0 and yard_avail > 0) else SURFACE_INSET, Color.WHITE if (rem > 0 and yard_avail > 0) else INK_MUTED, 38, 11)
				bd.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				bd.disabled = (rem <= 0 or yard_avail <= 0)
				bd.pressed.connect(func():
					var rd := core.dispatch_to_site(sid, 1)
					_show_toast(i18n.pick(rd, "msg"))
					core.save_game_file()
					_refresh_hud()
					_open_supply_sheet()
				)
				ar.add_child(bd)

				var br := _make_button(i18n.t("btn_recall_one"), SURFACE_INSET, INK_DARK if u_alc > 0 else INK_MUTED, 38, 11)
				br.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				br.disabled = (u_alc <= 0)
				br.pressed.connect(func():
					var rr := core.recall_from_site(sid, 1)
					_show_toast(i18n.pick(rr, "msg"))
					core.save_game_file()
					_refresh_hud()
					_open_supply_sheet()
				)
				ar.add_child(br)

				if rem > 0 and yard_avail == 0:
					var bgo := _make_button("شراء" if i18n.is_rtl() else "Buy", AMBER_BG, AMBER_INK, 38, 11)
					bgo.custom_minimum_size = Vector2(58, 38)
					bgo.pressed.connect(func(): supply_tab = "buy"; _open_supply_sheet())
					ar.add_child(bgo)
		return

	var cap := Label.new()
	cap.text = "%s: %d/%d · %s: %d/%d" % [i18n.t("lbl_capacity"), core.get_stored_units(), core.get_storage_capacity(), i18n.t("res_equipment"), core.get_stock_of("equipment"), int(core.config.get("procurement", {}).get("equipment_cap", 6))]
	cap.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(cap, 12, INK_MUTED)
	vb.add_child(cap)

	var ysum := Label.new()
	ysum.text = "%s — %s: %s · %s: %s · %s" % [i18n.t("lbl_yard_summary"), ("حديد" if i18n.is_rtl() else "Steel"), I18n.bidi_ltr(str(core.get_stock_of("structure"))), ("دهانات" if i18n.is_rtl() else "Paint"), I18n.bidi_ltr(str(core.get_stock_of("finishing"))), I18n.bidi_ltr("ELV: %d" % core.get_stock_of("elv_systems"))]
	ysum.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ysum.add_theme_stylebox_override("normal", _make_style(SURFACE_INSET, BORDER_WARM, 8, 1, 4))
	_style_label(ysum, 11, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(ysum)

	if core.sites.is_empty():
		var ns := Label.new()
		ns.text = i18n.t("lbl_no_sites_supply")
		ns.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(ns, 12, INK_MUTED)
		vb.add_child(ns)
	else:
		var phases: Array = []
		for s in core.sites:
			phases.append("%s · %s" % [str(s["id"]), i18n.t("phase_" + core.get_site_phase(s))])
		var pl := Label.new()
		pl.text = i18n.t("lbl_phase_now") + ": " + " | ".join(phases)
		pl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(pl, 13, TEAL_TEXT)
		vb.add_child(pl)

	var cards_sc := ScrollContainer.new()
	cards_sc.custom_minimum_size = Vector2(0, 310)
	cards_sc.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vb.add_child(cards_sc)
	var cards_v := VBoxContainer.new()
	cards_v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cards_v.add_theme_constant_override("separation", 6)
	cards_sc.add_child(cards_v)

	var need := core.get_procurement_needs()
	for res in EconomyCore.PROC_RES:
		var r := str(res)
		var have := core.get_stock_of(r)
		var req := int(need[r])
		var short := maxi(0, req - have)
		var price := core.get_market_price(r)
		var base := core.get_base_price(r)
		var is_deal := (core.market_deal_res == r)

		var card := PanelContainer.new()
		var border := BAD_RED if short > 0 else (GOOD_GREEN if is_deal else BORDER_WARM)
		card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, border, 12, 2 if (short > 0 or is_deal) else 1, 6))
		cards_v.add_child(card)
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		card.add_child(row)
		var info := VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		info.add_theme_constant_override("separation", 2)
		row.add_child(info)

		var nm := Label.new()
		var pct := int(round(100.0 * float(price) / maxf(1.0, float(base))))
		nm.text = "%s · %s (%d%%)" % [i18n.t("res_" + r), EconomyCore.fmt_money(price), pct]
		if is_deal:
			nm.text += " · " + i18n.t("lbl_deal")
		nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(nm, 13, INK_DARK)
		info.add_child(nm)

		var max_q := maxi(1, core.get_max_buyable(r, true))
		var sel_q := clampi(int(supply_qty.get(r, 1)), 1, max_q)
		supply_qty[r] = sel_q
		var is_direct := false
		var tot_cost := sel_q * price
		if r != "equipment":
			var pv := core.preview_material_purchase(r, sel_q, true)
			tot_cost = int(pv["cost"])
			is_direct = int(pv["direct_units"]) > 0

		var st := Label.new()
		st.text = "%s %d · %s %d" % [i18n.t("lbl_need_q"), req, i18n.t("lbl_booked" if r == "equipment" else "lbl_stock"), have]
		if r != "equipment" and have > req:
			st.text += " · %s: +%d" % [i18n.t("lbl_carryover"), have - req]
		if short > 0:
			st.text += " · %s %d" % [i18n.t("lbl_shortage"), short]
		if is_direct:
			st.text += " · " + i18n.t("lbl_direct_site")
		st.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(st, 12, AMBER_INK if is_direct else (BAD_RED if short > 0 else (GOOD_GREEN if req > 0 else INK_MUTED)))
		info.add_child(st)

		var ctrl_v := VBoxContainer.new()
		ctrl_v.add_theme_constant_override("separation", 4)
		row.add_child(ctrl_v)

		var step_r := HBoxContainer.new()
		step_r.add_theme_constant_override("separation", 2)
		ctrl_v.add_child(step_r)
		var b_minus := _make_button("−", SURFACE_INSET, INK_DARK, 30, 12)
		b_minus.custom_minimum_size = Vector2(30, 30)
		b_minus.disabled = sel_q <= 1
		b_minus.pressed.connect(func():
			supply_qty[r] = maxi(1, int(supply_qty.get(r, 1)) - 1)
			_open_supply_sheet()
		)
		step_r.add_child(b_minus)
		var ql := Label.new()
		ql.text = str(sel_q)
		ql.custom_minimum_size = Vector2(24, 30)
		ql.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		_style_label(ql, 12, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
		step_r.add_child(ql)
		var b_plus := _make_button("+", SURFACE_INSET, INK_DARK, 30, 12)
		b_plus.custom_minimum_size = Vector2(30, 30)
		b_plus.disabled = sel_q >= max_q
		b_plus.pressed.connect(func():
			supply_qty[r] = mini(max_q, int(supply_qty.get(r, 1)) + 1)
			_open_supply_sheet()
		)
		step_r.add_child(b_plus)

		var act_verb := ("حجز %d (%s)" if r == "equipment" else "شراء %d (%s)") if i18n.is_rtl() else ("Book %d (%s)" if r == "equipment" else "Buy %d (%s)")
		var bbuy := _make_button(act_verb % [sel_q, EconomyCore.fmt_money(tot_cost)], PRIMARY_TEAL if (short > 0 or is_deal) else SURFACE_INSET, Color.WHITE if (short > 0 or is_deal) else INK_DARK, 38, 11)
		bbuy.custom_minimum_size = Vector2(96, 38)
		bbuy.pressed.connect(func():
			var resd: Dictionary = core.book_equipment(sel_q) if r == "equipment" else core.buy_material(r, sel_q, true)
			_show_toast(i18n.pick(resd, "msg"))
			supply_qty[r] = 1
			core.save_game_file()
			_refresh_hud()
			_open_supply_sheet()
		)
		ctrl_v.add_child(bbuy)

		if r != "equipment" and have > 0:
			var sale_p := int(round(float(price) * 0.72 / 1000.0)) * 1000
			var avg_unit_cost := int(round(float(int(core.inventory[r]["cost"])) / float(maxi(1, have))))
			var net_pnl := sale_p - avg_unit_cost
			var net_s := ("+" if net_pnl > 0 else "") + EconomyCore.fmt_money(net_pnl)
			var sell_lbl := ("بيع 1 · صافي %s" if i18n.is_rtl() else "Sell 1 · Net %s") % net_s
			var bsell := _make_button(sell_lbl, Color("#FEE2E2"), BAD_RED, 44, 12)
			bsell.custom_minimum_size = Vector2(124, 44)
			bsell.pressed.connect(func():
				var rsell := core.sell_material(r, 1)
				_show_toast(i18n.pick(rsell, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_supply_sheet()
			)
			ctrl_v.add_child(bsell)

	var bsec := _make_button(i18n.t("btn_secure_needs"), INK_DARK if _has_supply_shortage() else SURFACE_INSET, BG_CREAM if _has_supply_shortage() else INK_MUTED, 44, 13)
	bsec.disabled = not _has_supply_shortage()
	bsec.pressed.connect(func():
		var rs := core.secure_quarter_needs()
		_show_toast(i18n.pick(rs, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_supply_sheet()
	)
	vb.add_child(bsec)

	var help_r := HBoxContainer.new()
	help_r.add_theme_constant_override("separation", 6)
	vb.add_child(help_r)
	var bcash := _make_button(i18n.t("btn_need_cash_help"), AMBER_BG, AMBER_INK, 40, 11)
	bcash.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bcash.pressed.connect(func(): _open_treasury_sheet())
	help_r.add_child(bcash)
	if core.get_stored_units() >= core.get_storage_capacity():
		var byard := _make_button(i18n.t("btn_expand_yard"), TEAL_BG, TEAL_TEXT, 40, 11)
		byard.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		byard.pressed.connect(func():
			active_build_id = "warehouse"
			_open_build_palette()
		)
		help_r.add_child(byard)

	if core.get_stock_of("equipment") > 0:
		var bcancel := _make_button(i18n.t("btn_cancel_equip"), Color("#FEE2E2"), BAD_RED, 44, 12)
		bcancel.pressed.connect(func():
			var rc := core.cancel_equipment_booking()
			_show_toast(i18n.pick(rc, "msg"))
			core.save_game_file()
			_refresh_hud()
			_open_supply_sheet()
		)
		vb.add_child(bcancel)

	var hint := Label.new()
	hint.text = i18n.t("supply_hint")
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(hint, 12, INK_MUTED)
	vb.add_child(hint)


func _open_treasury_sheet() -> void:
	## Clickable Treasury, Owner Equity Inject (10K/20K) & Sellable Assets sheet (closes Ahmed's live-playtest gap!).
	_hide_sheets()
	land_legend.visible = false
	sheet_scrim.visible = true
	treasury_sheet.visible = true
	_clear_children(treasury_sheet)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	treasury_sheet.add_child(vb)
	_make_sheet_header(vb, i18n.t("treasury_title"))

	var summary := Label.new()
	var debt := core.get_total_bank_debt()
	var avail_cr := maxi(0, core.get_bank_credit_limit() - debt)
	var pers_net := core.get_ceo_salary() - core.get_personal_living()
	var pers_net_s := ("+" if pers_net >= 0 else "") + EconomyCore.fmt_money(pers_net)
	var pers_lbl := ("صافي الشخصي/ربع" if i18n.is_rtl() else "Pers Net/Q")
	summary.text = "%s: %s · %s: %s · %s: %s\n%s: %s · %s: %s · %s: %s\n%s: %s · %s: %s\n%s: %s" % [
		i18n.t("hud_corp"), I18n.bidi_ltr(EconomyCore.fmt_money(core.company_cash)),
		i18n.t("hud_pers"), I18n.bidi_ltr(EconomyCore.fmt_money(core.personal_cash)),
		i18n.t("lbl_debt"), I18n.bidi_ltr(EconomyCore.fmt_money(debt)),
		i18n.t("lbl_lg"), I18n.bidi_ltr(EconomyCore.fmt_money(core.lg_restricted_cash)),
		i18n.t("lbl_re"), I18n.bidi_ltr(EconomyCore.fmt_money(core.retained_earnings)),
		i18n.t("lbl_eq"), I18n.bidi_ltr(EconomyCore.fmt_money(core.compute_net_equity())),
		i18n.t("lbl_in_transit_cash"), I18n.bidi_ltr(EconomyCore.fmt_money(core.get_pending_receivables_total())),
		i18n.t("lbl_fixed_opex"), I18n.bidi_ltr(EconomyCore.fmt_money(core.get_quarterly_fixed_overhead())),
		pers_lbl, I18n.bidi_ltr("%s (%s − %s)" % [pers_net_s, EconomyCore.fmt_money(core.get_ceo_salary()), EconomyCore.fmt_money(core.get_personal_living())])
	]
	summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	summary.add_theme_stylebox_override("normal", _make_style(SURFACE_INSET, BORDER_WARM, 10, 1, 8))
	_style_label(summary, 12, INK_DARK)
	vb.add_child(summary)

	# M3: IFRS 15 Balance Sheet Transparency Strip
	var bs_lbl := Label.new()
	bs_lbl.name = "IFRS15BalanceStrip"
	var ca_ret := core.get_total_contract_assets()
	var cl_adv := core.get_total_contract_liabilities()
	var sup_pay := core.get_total_supplier_payables()
	var sub_ret := core.get_total_sub_retentions()
	bs_lbl.text = ("%s — أصل محتجز: %s · التزام مقدمات: %s · موردون: %s · محتجز باطن: %s" if i18n.is_rtl() else "%s — Ret Asset: %s · Adv Liab: %s · Suppliers: %s · Sub Ret: %s") % [
		i18n.t("lbl_bs_strip"),
		I18n.bidi_ltr(EconomyCore.fmt_money(ca_ret)),
		I18n.bidi_ltr(EconomyCore.fmt_money(cl_adv)),
		I18n.bidi_ltr(EconomyCore.fmt_money(sup_pay)),
		I18n.bidi_ltr(EconomyCore.fmt_money(sub_ret))
	]
	bs_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	bs_lbl.add_theme_stylebox_override("normal", _make_style(CARD_WHITE, BORDER_WARM, 8, 1, 6))
	_style_label(bs_lbl, 11, INK_MUTED)
	vb.add_child(bs_lbl)

	if pers_net < 0 and core.personal_cash <= 4 * absi(pers_net):
		var pw := Label.new()
		pw.text = ("تحذير: رصيدك الشخصي ينخفض %s كل ربع — وزّع أرباحًا أو طوّر العصر!" % EconomyCore.fmt_money(pers_net)) if i18n.is_rtl() else ("Warning: Personal cash drops %s/Q — pay dividend or advance Era!" % EconomyCore.fmt_money(pers_net))
		pw.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		pw.add_theme_stylebox_override("normal", _make_style(Color("#FEE2E2"), BAD_RED, 8, 1, 6))
		_style_label(pw, 11, BAD_RED, HORIZONTAL_ALIGNMENT_CENTER)
		vb.add_child(pw)

	# M1: Bank Financing Card (match remaining project duration OR hold cash longer for new projects)
	var b_card := PanelContainer.new()
	b_card.add_theme_stylebox_override("panel", _make_style(TEAL_BG, PRIMARY_TEAL, 10, 1, 8))
	vb.add_child(b_card)
	var bv := VBoxContainer.new()
	bv.add_theme_constant_override("separation", 5)
	b_card.add_child(bv)
	var b_title := Label.new()
	b_title.text = "%s · %s: %s · %.1f%%/Q" % [i18n.t("bank_title"), i18n.t("lbl_credit_avail"), EconomyCore.fmt_money(avail_cr), core.get_bank_rate_q() * 100.0]
	b_title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(b_title, 11, TEAL_TEXT)
	bv.add_child(b_title)

	var tr_row := HBoxContainer.new()
	tr_row.add_theme_constant_override("separation", 4)
	bv.add_child(tr_row)
	var bridge_q := core.get_bridge_tenor_q()
	var b_br := _make_button("%s (%dQ)" % [i18n.t("btn_tenor_bridge"), bridge_q], INK_DARK if bank_tenor_mode == "bridge" else CARD_WHITE, Color.WHITE if bank_tenor_mode == "bridge" else INK_DARK, 36, 11)
	b_br.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_br.pressed.connect(func(): bank_tenor_mode = "bridge"; _open_treasury_sheet())
	tr_row.add_child(b_br)
	var b_gr := _make_button(i18n.t("btn_tenor_growth"), INK_DARK if bank_tenor_mode == "growth" else CARD_WHITE, Color.WHITE if bank_tenor_mode == "growth" else INK_DARK, 36, 11)
	b_gr.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_gr.pressed.connect(func(): bank_tenor_mode = "growth"; _open_treasury_sheet())
	tr_row.add_child(b_gr)

	var chosen_q := bridge_q if bank_tenor_mode == "bridge" else 6
	var l_row := HBoxContainer.new()
	l_row.add_theme_constant_override("separation", 4)
	bv.add_child(l_row)
	for l_item in [{"amt": 500000, "k": "btn_loan_50k"}, {"amt": 1000000, "k": "btn_loan_100k"}, {"amt": 2000000, "k": "btn_loan_200k"}]:
		var l_amt: int = int(l_item["amt"])
		var lb := _make_button(i18n.t(str(l_item["k"])), PRIMARY_TEAL if avail_cr >= l_amt else SURFACE_INSET, Color.WHITE if avail_cr >= l_amt else INK_MUTED, 38, 11)
		lb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		lb.disabled = avail_cr < l_amt
		lb.pressed.connect(func():
			var rl := core.take_bank_loan(l_amt, chosen_q)
			_show_toast(i18n.pick(rl, "msg"))
			core.save_game_file()
			_refresh_hud()
			_open_treasury_sheet()
		)
		l_row.add_child(lb)

	if debt > 0:
		var brp := _make_button("%s (%s)" % [i18n.t("btn_repay_loan"), EconomyCore.fmt_money(int(core.bank_loans[0]["remaining"]))], AMBER_BORDER, Color.WHITE, 38, 11)
		brp.disabled = core.company_cash < int(core.bank_loans[0]["remaining"])
		brp.pressed.connect(func():
			var rr := core.repay_bank_loan()
			_show_toast(i18n.pick(rr, "msg"))
			core.save_game_file()
			_refresh_hud()
			_open_treasury_sheet()
		)
		bv.add_child(brp)

	var inj_r := HBoxContainer.new()
	inj_r.add_theme_constant_override("separation", 4)
	vb.add_child(inj_r)
	var b5 := _make_button(i18n.t("btn_inject_5k"), PRIMARY_TEAL if core.personal_cash >= 50000 else SURFACE_INSET, Color.WHITE if core.personal_cash >= 50000 else INK_MUTED, 42, 11)
	b5.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b5.disabled = core.personal_cash < 50000
	b5.pressed.connect(func():
		var r := core.inject_owner_equity(50000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_treasury_sheet()
	)
	inj_r.add_child(b5)
	var b10 := _make_button("ضخ 100K" if i18n.is_rtl() else "Inject 100K", PRIMARY_TEAL if core.personal_cash >= 100000 else SURFACE_INSET, Color.WHITE if core.personal_cash >= 100000 else INK_MUTED, 42, 11)
	b10.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b10.disabled = core.personal_cash < 100000
	b10.pressed.connect(func():
		var r := core.inject_owner_equity(100000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_treasury_sheet()
	)
	inj_r.add_child(b10)
	var b20 := _make_button("ضخ 200K" if i18n.is_rtl() else "Inject 200K", PRIMARY_TEAL if core.personal_cash >= 200000 else SURFACE_INSET, Color.WHITE if core.personal_cash >= 200000 else INK_MUTED, 42, 11)
	b20.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b20.disabled = core.personal_cash < 200000
	b20.pressed.connect(func():
		var r := core.inject_owner_equity(200000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_treasury_sheet()
	)
	inj_r.add_child(b20)
	var all_amt := int(floor(float(core.personal_cash) / 10000.0)) * 10000
	var ball := _make_button(i18n.t("btn_inject_all"), INK_DARK if all_amt >= 10000 else SURFACE_INSET, Color.WHITE if all_amt >= 10000 else INK_MUTED, 42, 11)
	ball.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ball.disabled = all_amt < 10000
	ball.pressed.connect(func():
		var r := core.inject_owner_equity(all_amt)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_treasury_sheet()
	)
	inj_r.add_child(ball)

	var bdiv := _make_button(i18n.t("lbl_dividend"), AMBER_BG, AMBER_INK, 42, 12)
	bdiv.pressed.connect(func():
		var r := core.pay_dividend(150000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_treasury_sheet()
	)
	vb.add_child(bdiv)

	var s_head := Label.new()
	s_head.text = i18n.t("lbl_sellable_assets")
	_style_label(s_head, 13, INK_DARK)
	vb.add_child(s_head)

	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(0, 120)
	vb.add_child(sc)
	var lv_box := VBoxContainer.new()
	lv_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lv_box.add_theme_constant_override("separation", 6)
	sc.add_child(lv_box)

	var bdefs: Dictionary = core.config.get("buildings", {})
	var dev_items: Array = []
	var op_items: Array = []
	for t in core.tiles:
		if str(t["owner"]) != "player":
			continue
		var bid := str(t["building"])
		if bid == "hq" or bid == "apartment":
			continue
		if bid != "" and bdefs.has(bid) and bool(bdefs[bid].get("is_dev_property", false)):
			dev_items.append(t)
		else:
			op_items.append(t)
	var found_any := not dev_items.is_empty() or not op_items.is_empty()
	for grp in [{"lbl": "lbl_dev_sell_group", "items": dev_items, "is_dev": true}, {"lbl": "lbl_liq_group", "items": op_items, "is_dev": false}]:
		if grp["items"].is_empty():
			continue
		var gl := Label.new()
		gl.text = i18n.t(grp["lbl"])
		_style_label(gl, 11, GOOD_GREEN if bool(grp["is_dev"]) else INK_MUTED)
		lv_box.add_child(gl)
		for t in grp["items"]:
			var bid := str(t["building"])
			var tx := int(t["x"])
			var ty := int(t["y"])
			var title_s := ("أرض فارغة (%d,%d)" % [tx, ty]) if i18n.is_rtl() else ("Empty Plot (%d,%d)" % [tx, ty])
			var sq_t := core.get_property_sale_quote(tx, ty)
			var sale_val := int(sq_t["sale_price"])
			var prof_t := int(sq_t["profit"])
			if bid != "" and bdefs.has(bid):
				var blv := clampi(int(t["level"]), 1, 3)
				title_s = "%s (L%d · %d,%d)" % [i18n.pick(bdefs[bid], "name"), blv, tx, ty]
			var card := PanelContainer.new()
			card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, GOOD_GREEN if (bool(grp["is_dev"]) and prof_t >= 0) else BORDER_WARM, 10, 1, 8))
			lv_box.add_child(card)
			var row := HBoxContainer.new()
			card.add_child(row)
			var lbl := Label.new()
			var net_sign := "+" if prof_t >= 0 else ""
			var sub_p := (("بيع %s · صافي %s" if i18n.is_rtl() else "Sale %s · Net %s") % [I18n.bidi_ltr(EconomyCore.fmt_money(sale_val)), I18n.bidi_ltr(net_sign + EconomyCore.fmt_money(prof_t))])
			lbl.text = "%s\n%s" % [title_s, sub_p]
			lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			_style_label(lbl, 12, GOOD_GREEN if prof_t >= 0 else BAD_RED)
			row.add_child(lbl)
			var bs := _make_button("بيع" if i18n.is_rtl() else "Sell", TEAL_BG if (bool(grp["is_dev"]) and prof_t >= 0) else Color("#FEE2E2"), TEAL_TEXT if (bool(grp["is_dev"]) and prof_t >= 0) else BAD_RED, 44, 12)
			bs.custom_minimum_size = Vector2(72, 44)
			bs.pressed.connect(func():
				var rs := core.sell_property(tx, ty)
				if bool(rs.get("ok", false)):
					if sfx:
						sfx.play_coin()
					if world:
						world.trigger_coin_fx(float(tx), float(ty))
				_show_toast(i18n.pick(rs, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_treasury_sheet()
				world.queue_redraw()
			)
			row.add_child(bs)
	if not found_any:
		var nl := Label.new()
		nl.text = i18n.t("lbl_no_sellable")
		nl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(nl, 12, INK_MUTED)
		lv_box.add_child(nl)


func _open_advisors_sheet() -> void:
	_hide_sheets()
	land_legend.visible = false
	sheet_scrim.visible = true
	advisors_sheet.visible = true
	_clear_children(advisors_sheet)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	advisors_sheet.add_child(vb)

	_make_sheet_header(vb, i18n.t("advisors_title"))

	# Sales Annual QBR Target Card
	var qbr_c := PanelContainer.new()
	qbr_c.add_theme_stylebox_override("panel", _make_style(TEAL_BG, PRIMARY_TEAL, 10, 1, 8))
	vb.add_child(qbr_c)
	var qbr_l := Label.new()
	var ytd := int(core.sales_qbr.get("ytd_won", 0))
	var tgt := maxi(1, int(core.sales_qbr.get("annual_target", 3600000)))
	var pct := mini(999, int(round(float(ytd) / float(tgt) * 100.0)))
	qbr_l.text = "%s: %s / %s (%d%%) · %s: %s" % [i18n.t("lbl_qbr_title"), EconomyCore.fmt_money(ytd), EconomyCore.fmt_money(tgt), pct, ("آخر تقييم" if i18n.is_rtl() else "Last Grade"), str(core.sales_qbr.get("last_grade", "B"))]
	qbr_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(qbr_l, 12, TEAL_TEXT, HORIZONTAL_ALIGNMENT_CENTER)
	qbr_c.add_child(qbr_l)

	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(0, 290)
	vb.add_child(sc)
	var lv := VBoxContainer.new()
	lv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lv.add_theme_constant_override("separation", 8)
	sc.add_child(lv)

	if core.advisor_proposals.is_empty():
		var el := Label.new()
		el.text = "لا توجد توصيات معلّقة حاليًا." if i18n.is_rtl() else "No pending advisor proposals this quarter."
		_style_label(el, 12, INK_MUTED, HORIZONTAL_ALIGNMENT_CENTER)
		lv.add_child(el)

	for p in core.advisor_proposals:
		var pid := str(p.get("id", ""))
		var st := str(p.get("status", "pending"))
		var card := PanelContainer.new()
		card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, AMBER_BORDER if st == "pending" else BORDER_WARM, 12, 1, 10))
		lv.add_child(card)
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 4)
		card.add_child(cv)

		var hdr := Label.new()
		hdr.text = "%s · %s [%s]" % [i18n.pick(p, "name"), i18n.pick(p, "role"), i18n.pick(p, "kpi")]
		hdr.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(hdr, 12, INK_DARK)
		cv.add_child(hdr)

		var tl := Label.new()
		tl.text = "%s — %s" % [i18n.pick(p, "title"), i18n.pick(p, "body")]
		tl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(tl, 12, INK_BODY)
		cv.add_child(tl)

		var bs := Label.new()
		bs.text = "%s: %s" % [i18n.t("lbl_blindspot"), i18n.pick(p, "blindspot")]
		bs.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(bs, 12, AMBER_INK)
		cv.add_child(bs)

		if st == "pending":
			var is_risky := false
			if str(p.get("action", "")) == "submit_bid":
				is_risky = (core.get_effective_occupied_slots() >= core.get_max_parallel_sites()) or (core.company_cash < 1000000)
			elif str(p.get("action", "")) == "buy_material":
				var est_b := core.get_market_price(str(p.get("res", "structure"))) * int(p.get("qty", 1))
				is_risky = (core.company_cash - est_b < 500000)
			if is_risky:
				var rl_w := Label.new()
				rl_w.text = i18n.t("lbl_adv_risk")
				rl_w.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				rl_w.add_theme_stylebox_override("normal", _make_style(Color("#FEE2E2"), BAD_RED, 6, 1, 4))
				_style_label(rl_w, 11, BAD_RED)
				cv.add_child(rl_w)
			var br := HBoxContainer.new()
			br.add_theme_constant_override("separation", 6)
			cv.add_child(br)
			var b_app := _make_button(i18n.t("btn_accept"), PRIMARY_TEAL, Color.WHITE, 44, 12)
			b_app.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_app.pressed.connect(func():
				var r := core.respond_advisor_proposal(pid, true)
				if sfx:
					if bool(r.get("ok", false)): sfx.play_click()
					else: sfx.play_warn()
				_show_toast(i18n.pick(r, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_advisors_sheet()
				world.queue_redraw()
			)
			br.add_child(b_app)
			var b_rej := _make_button(i18n.t("btn_reject"), SURFACE_INSET, INK_DARK, 44, 12)
			b_rej.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b_rej.pressed.connect(func():
				var r := core.respond_advisor_proposal(pid, false)
				if sfx:
					sfx.play_click()
				_show_toast(i18n.pick(r, "msg"))
				core.save_game_file()
				_refresh_hud()
				_open_advisors_sheet()
			)
			br.add_child(b_rej)
		else:
			var sl := Label.new()
			if st == "blocked":
				sl.text = "%s: %s" % [i18n.t("lbl_adv_blocked"), i18n.pick(p, "note")]
				sl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				_style_label(sl, 11, BAD_RED)
			else:
				sl.text = i18n.t("lbl_status_approved" if st == "approved" else "lbl_status_rejected")
				_style_label(sl, 11, GOOD_GREEN if st == "approved" else INK_MUTED)
			cv.add_child(sl)


func _open_era_sheet() -> void:
	_hide_sheets()
	land_legend.visible = false
	sheet_scrim.visible = true
	era_sheet.visible = true
	_clear_children(era_sheet)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	era_sheet.add_child(vb)

	_make_sheet_header(vb, i18n.t("era_title"))

	# 3-Era RTL/LTR Timeline
	var tl := HBoxContainer.new()
	tl.add_theme_constant_override("separation", 6)
	vb.add_child(tl)
	for e_num in [1, 2, 3]:
		var edef: Dictionary = core.config["eras"][str(e_num)]
		var done: bool = core.era > e_num
		var cur: bool = core.era == e_num
		var pill := Label.new()
		pill.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pill.text = "%s%d · %s" % [i18n.t("hud_era_short"), e_num, i18n.pick(edef, "name")]
		var pbg := PRIMARY_TEAL if done else (INK_DARK if cur else SURFACE_INSET)
		var pfg := Color.WHITE if (done or cur) else INK_MUTED
		pill.add_theme_stylebox_override("normal", _make_style(pbg, AMBER_BORDER if cur else BORDER_WARM, 10, 2 if cur else 1, 8))
		_style_label(pill, 12, pfg, HORIZONTAL_ALIGNMENT_CENTER)
		tl.add_child(pill)

	if core.era < 3:
		var next_e := core.era + 1
		var reqs := core.get_era_requirements(next_e)
		var done_c := 0
		for rq in reqs:
			if bool(rq["ok"]):
				done_c += 1
			var row := Label.new()
			row.text = ("%s " % ("+" if bool(rq["ok"]) else "•")) + i18n.pick(rq, "label") + " (%s/%s)" % [EconomyCore.fmt_money(int(rq["cur"])) if int(rq["goal"]) >= 10000 else str(int(rq["cur"])), EconomyCore.fmt_money(int(rq["goal"])) if int(rq["goal"]) >= 10000 else str(int(rq["goal"]))]
			row.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(row, 12, GOOD_GREEN if bool(rq["ok"]) else INK_BODY)
			vb.add_child(row)

		var b_adv := _make_button(i18n.t("btn_advance_era") + " %d (%d/%d) %s" % [next_e, done_c, reqs.size(), i18n.arrow_next()], AMBER_BORDER if core.can_advance_era() else SURFACE_INSET, Color.WHITE if core.can_advance_era() else INK_MUTED, 48, 14)
		b_adv.disabled = not core.can_advance_era()
		b_adv.pressed.connect(func():
			var r := core.advance_era()
			_show_toast(i18n.pick(r, "msg"))
			if bool(r["ok"]):
				_show_era_celebration(int(r["era"]))
			core.save_game_file()
			_refresh_hud()
			_hide_sheets()
			world.queue_redraw()
		)
		vb.add_child(b_adv)
	else:
		var mx := Label.new()
		mx.text = "Age III Empire Unlocked — 3 Parallel Sites, Mega S4/S5 & Tier 4 Waterfront!" if not i18n.is_rtl() else "بلغت العصر الثالث (المجموعة): 3 مشاريع متوازية ومناقصات عملاقة وواجهة مائية A+!"
		mx.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		mx.add_theme_stylebox_override("normal", _make_style(TEAL_BG, PRIMARY_TEAL, 10, 1, 10))
		_style_label(mx, 13, TEAL_TEXT, HORIZONTAL_ALIGNMENT_CENTER)
		vb.add_child(mx)


func _show_era_celebration(new_era: int) -> void:
	_clear_children(era_banner)
	var vb := VBoxContainer.new()
	era_banner.add_child(vb)
	var t := Label.new()
	t.text = "%s — %s %d" % [i18n.t("era_celebrate"), i18n.t("dock_era"), new_era]
	_style_label(t, 15, AMBER_BG, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(t)
	_reposition_hud_overlays()
	era_banner.visible = true
	era_banner_timer = 6.0


func _on_end_quarter(from_clock: bool = false) -> void:
	if core.game_over:
		_open_quarter_end()
		return
	quarter_elapsed = 0.0
	if quarter_bar:
		quarter_bar.anchor_right = 0.0
	var res := core.end_quarter()
	if sfx:
		sfx.play_turn()
	core.save_game_file()
	_refresh_hud()
	world.queue_redraw()
	# M1 Smart Auto-Pause on important events (new shock, VO, marriage, era ready, shortage)
	var shock_new: bool = core.shocks_seen.size() > _last_seen_shock_cnt
	_last_seen_shock_cnt = core.shocks_seen.size()
	var era_ready_now: bool = core.can_advance_era()
	var era_just_ready: bool = era_ready_now and not _last_era_ready
	_last_era_ready = era_ready_now
	var important: bool = shock_new or era_just_ready or (not core.vo_pending.is_empty()) or core.marriage_pending or _has_supply_shortage()
	if from_clock and important:
		sim_speed = 0
		_refresh_speed_buttons()
		_show_toast(i18n.t("lbl_auto_paused"))
	if bool(res.get("game_over", false)):
		_open_quarter_end()
	elif core.marriage_pending:
		_open_marriage_dialog()
	elif not from_clock or important:
		_open_weekly_report(res)


func _open_weekly_report(res: Dictionary) -> void:
	_hide_sheets()
	sheet_scrim.visible = true
	weekly_report.visible = true
	_clear_children(weekly_report)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	weekly_report.add_child(vb)

	_make_sheet_header(vb, "%s %s · %s" % [i18n.t("report_title"), i18n.fmt_quarter(int(res["ended_year"]), int(res["ended_q"])), EconomyCore.fmt_money(int(res["delta_cash"]))])

	for item in res.get("report", []):
		var card := PanelContainer.new()
		var bc := GOOD_GREEN if item["sev"] == "good" else (BAD_RED if item["sev"] == "bad" else (AMBER_BORDER if item["sev"] == "warn" else BORDER_WARM))
		card.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, bc, 10, 2, 10))
		vb.add_child(card)
		var lbl := Label.new()
		lbl.text = "%s: %s" % [i18n.pick(item, "tag"), i18n.pick(item, "text")]
		lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(lbl, 13, INK_DARK)
		card.add_child(lbl)

	# Direct Clearance Deal button when supplier offers a discount!
	if core.market_deal_res != "":
		var bdeal := _make_button(i18n.t("btn_open_deal"), GOOD_GREEN, Color.WHITE, 46, 13)
		bdeal.pressed.connect(_open_supply_sheet)
		vb.add_child(bdeal)

	# Direct cash-rescue button when company cash is negative!
	if core.company_cash < 0:
		var bfix := _make_button(i18n.t("btn_fix_cash"), BAD_RED, Color.WHITE, 46, 13)
		bfix.pressed.connect(_open_treasury_sheet)
		vb.add_child(bfix)

	# Game-First Optional 3-Line Smart Note button (collapsed by default!)
	if not core.last_note.is_empty():
		var nb := _make_button("• " + i18n.t("btn_note_open"), AMBER_BG, AMBER_INK, 44, 13)
		nb.add_theme_stylebox_override("normal", _make_style(AMBER_BG, AMBER_BORDER, 10, 1, 8))
		nb.pressed.connect(_open_smart_note_modal)
		vb.add_child(nb)

	var bc := _make_button(i18n.t("btn_continue_q") + " " + i18n.arrow_next(), PRIMARY_TEAL, Color.WHITE, 46, 14)
	bc.pressed.connect(_hide_sheets)
	vb.add_child(bc)


func _open_smart_note_modal() -> void:
	_hide_modals()
	modal_scrim.visible = true
	note_dialog.visible = true
	_clear_children(note_dialog)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	note_dialog.add_child(vb)

	var t := Label.new()
	t.text = i18n.t("note_title")
	_style_label(t, 16, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(t)

	for sec in [
		{"k": "note_verdict", "v": i18n.pick(core.last_note, "verdict")},
		{"k": "note_impact", "v": i18n.pick(core.last_note, "impact")},
		{"k": "note_world", "v": i18n.pick(core.last_note, "case")}
	]:
		var box := PanelContainer.new()
		box.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, BORDER_WARM, 10, 1, 8))
		vb.add_child(box)
		var sv := VBoxContainer.new()
		box.add_child(sv)
		var h := Label.new()
		h.text = i18n.t(sec["k"])
		_style_label(h, 12, AMBER_INK)
		sv.add_child(h)
		var b := Label.new()
		b.text = str(sec["v"])
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(b, 13, INK_DARK)
		sv.add_child(b)

	var tid := str(core.last_note.get("theory_id", ""))
	if tid != "" and core.theories_by_id.has(tid):
		var bt := _make_button(i18n.t("btn_theory_more"), TEAL_BG, TEAL_TEXT, 44, 13)
		bt.pressed.connect(func(): _open_theory_modal(tid))
		vb.add_child(bt)

	var bcl := _make_button(i18n.t("btn_close"), INK_DARK, BG_CREAM, 46, 13)
	bcl.pressed.connect(_hide_modals)
	vb.add_child(bcl)


func _open_theory_modal(tid: String) -> void:
	_hide_modals()
	modal_scrim.visible = true
	theory_dialog.visible = true
	_clear_children(theory_dialog)
	var th: Dictionary = core.theories_by_id.get(tid, {})
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	theory_dialog.add_child(vb)

	var nm := Label.new()
	nm.text = str(th.get("name_en", th.get("en", tid))) if not i18n.is_rtl() else str(th.get("name", tid))
	nm.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(nm, 18, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(nm)

	var desc := Label.new()
	desc.text = i18n.pick(th, "desc")
	desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(desc, 13, INK_BODY)
	vb.add_child(desc)

	for pair in [["sec_evidence", "evidence"], ["sec_limits", "limits"], ["sec_misuse", "misuse"], ["sec_local", "localLink"]]:
		var key_name: String = "local_en" if (pair[1] == "localLink" and not i18n.is_rtl()) else (pair[1] + "_en" if not i18n.is_rtl() else pair[1])
		var txt := str(th.get(key_name, th.get(pair[1], "")))
		if txt == "":
			continue
		var box := PanelContainer.new()
		box.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, BORDER_WARM, 10, 1, 8))
		vb.add_child(box)
		var sv := VBoxContainer.new()
		box.add_child(sv)
		var hl := Label.new()
		hl.text = i18n.t(pair[0])
		_style_label(hl, 12, AMBER_INK)
		sv.add_child(hl)
		var bl := Label.new()
		bl.text = txt
		bl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(bl, 12, INK_DARK)
		sv.add_child(bl)

	var bcl := _make_button(i18n.t("btn_close"), PRIMARY_TEAL, Color.WHITE, 46, 13)
	bcl.pressed.connect(_hide_modals)
	vb.add_child(bcl)


func _open_marriage_dialog() -> void:
	_hide_modals()
	modal_scrim.visible = true
	marriage_dialog.visible = true
	_clear_children(marriage_dialog)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	marriage_dialog.add_child(vb)

	var t := Label.new()
	t.text = i18n.t("marriage_title")
	_style_label(t, 16, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(t)
	var d := Label.new()
	d.text = i18n.t("marriage_desc")
	d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(d, 13, INK_BODY)
	vb.add_child(d)
	var by := _make_button(i18n.t("btn_marry"), PRIMARY_TEAL, Color.WHITE, 46, 13)
	by.pressed.connect(func():
		var r := core.marry_action(true)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_hide_modals()
	)
	vb.add_child(by)
	var bn := _make_button(i18n.t("btn_defer"), SURFACE_INSET, INK_DARK, 44, 13)
	bn.pressed.connect(func():
		core.marry_action(false)
		core.save_game_file()
		_hide_modals()
	)
	vb.add_child(bn)


func _open_notebook() -> void:
	_hide_sheets()
	sheet_scrim.visible = true
	notebook_drawer.visible = true
	_clear_children(notebook_drawer)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	notebook_drawer.add_child(vb)

	_make_sheet_header(vb, i18n.t("notebook_title"))

	var kpi := Label.new()
	kpi.text = "%s: %s · %s: %d · %s: %d%% · %s: %s" % [i18n.t("lbl_eq"), EconomyCore.fmt_money(core.compute_net_equity()), i18n.t("lbl_rep"), core.reputation, i18n.t("lbl_burnout"), core.burnout, i18n.t("lbl_lg"), EconomyCore.fmt_money(core.lg_restricted_cash)]
	kpi.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(kpi, 12, INK_MUTED)
	vb.add_child(kpi)

	var fr := HBoxContainer.new()
	fr.add_theme_constant_override("separation", 6)
	vb.add_child(fr)
	var binj := _make_button(i18n.t("lbl_inject"), TEAL_BG, TEAL_TEXT, 44, 11)
	binj.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	binj.pressed.connect(func():
		var r := core.inject_owner_equity(200000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_notebook()
	)
	fr.add_child(binj)
	var bdiv := _make_button(i18n.t("lbl_dividend"), AMBER_BG, AMBER_INK, 44, 11)
	bdiv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bdiv.pressed.connect(func():
		var r := core.pay_dividend(150000)
		_show_toast(i18n.pick(r, "msg"))
		core.save_game_file()
		_refresh_hud()
		_open_notebook()
	)
	fr.add_child(bdiv)

	var tabs := HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 4)
	vb.add_child(tabs)
	for tk in [["ledger", "tab_ledger"], ["shocks", "tab_shocks"], ["theories", "tab_theories"]]:
		var tb := _make_button(i18n.t(tk[1]), INK_DARK if nb_tab == tk[0] else SURFACE_INSET, BG_CREAM if nb_tab == tk[0] else INK_DARK, 44, 11)
		tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tb.pressed.connect(func(): nb_tab = tk[0]; _open_notebook())
		tabs.add_child(tb)
	var b_sfx := _make_button(i18n.t("btn_sfx_on" if (sfx and sfx.enabled) else "btn_sfx_off"), SURFACE_INSET, INK_DARK, 44, 11)
	b_sfx.custom_minimum_size = Vector2(68, 44)
	b_sfx.pressed.connect(func():
		if sfx:
			sfx.enabled = not sfx.enabled
			if sfx.enabled: sfx.play_click()
		_open_notebook()
	)
	tabs.add_child(b_sfx)
	var b_pfx := _make_button(i18n.t("btn_pfx_on" if post_fx_enabled else "btn_pfx_off"), AMBER_BG if post_fx_enabled else SURFACE_INSET, AMBER_INK if post_fx_enabled else INK_DARK, 44, 11)
	b_pfx.custom_minimum_size = Vector2(66, 44)
	b_pfx.pressed.connect(func():
		post_fx_enabled = not post_fx_enabled
		if post_layer:
			post_layer.visible = post_fx_enabled
		_open_notebook()
	)
	tabs.add_child(b_pfx)

	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(0, 230)
	vb.add_child(scroll)
	var lv := VBoxContainer.new()
	lv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lv.add_theme_constant_override("separation", 4)
	scroll.add_child(lv)

	if nb_tab == "ledger":
		for e in core.ledger.slice(0, 18):
			var l := Label.new()
			l.text = "[%s] %s: %s" % [i18n.fmt_quarter(int(e["year"]), int(e["quarter"])), i18n.pick(e, "note"), EconomyCore.fmt_money(int(e["amount"]))]
			l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(l, 12, GOOD_GREEN if int(e["amount"]) >= 0 else BAD_RED)
			lv.add_child(l)
	elif nb_tab == "shocks":
		if core.shocks_seen.is_empty():
			var nl := Label.new()
			nl.text = "2000–2026 shocks log here as history unfolds." if not i18n.is_rtl() else "تُسجَّل هنا أزمات 2000–2026 (بما فيها 2008 وكورونا 2020) عند وقوعها."
			nl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(nl, 12, INK_MUTED)
			lv.add_child(nl)
		for sid in core.shocks_seen.keys():
			var sd: Dictionary = core.shocks_seen[sid]
			var box := PanelContainer.new()
			box.add_theme_stylebox_override("panel", _make_style(CARD_WHITE, AMBER_BORDER, 8, 1, 6))
			lv.add_child(box)
			var sl := Label.new()
			sl.text = "%s\n%s" % [i18n.pick(sd, "title"), i18n.pick(sd, "case")]
			sl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(sl, 12, INK_DARK)
			box.add_child(sl)
	else:
		for tid in core.seen_theories.keys():
			var th: Dictionary = core.theories_by_id.get(tid, {})
			var bt := _make_button((str(th.get("name_en", tid)) if not i18n.is_rtl() else str(th.get("name", tid))), SURFACE_INSET, INK_DARK, 44, 12)
			bt.pressed.connect(func(): _open_theory_modal(str(tid)))
			lv.add_child(bt)


func _open_quarter_end() -> void:
	_hide_modals()
	modal_scrim.visible = true
	quarter_dialog.visible = true
	_clear_children(quarter_dialog)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	quarter_dialog.add_child(vb)

	var tkey := "end_title_completed" if core.outcome == "completed" else ("end_title_burnout" if core.outcome == "burnout_collapse" else "end_title_bankruptcy")
	var t := Label.new()
	t.text = i18n.t(tkey)
	_style_label(t, 18, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(t)

	var rl := Label.new()
	rl.text = i18n.t("rank_" + (core.rank if core.rank != "" else "survived"))
	rl.add_theme_stylebox_override("normal", _make_style(AMBER_BG, AMBER_BORDER, 10, 1, 8))
	_style_label(rl, 14, AMBER_INK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(rl)

	var stats_l := Label.new()
	stats_l.text = "%s: %s\n%s: %d · %s: %d\n2008: %s · 2020 COVID: %s" % [
		i18n.t("lbl_eq"), EconomyCore.fmt_money(core.final_equity),
		i18n.t("dock_era"), core.era,
		i18n.t("tab_active"), int(core.stats["sites_completed"]),
		("+" if core.shocks_survived.has("gfc_2008") else "-"),
		("+" if core.shocks_survived.has("covid_2020") else "-")
	]
	_style_label(stats_l, 13, INK_BODY, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(stats_l)

	if core.outcome == "completed":
		var be := _make_button(i18n.t("btn_endless"), PRIMARY_TEAL, Color.WHITE, 46, 13)
		be.pressed.connect(func():
			core.enable_endless_mode()
			_hide_modals()
			_refresh_hud()
		)
		vb.add_child(be)

	var bn := _make_button(i18n.t("btn_new_game"), SURFACE_INSET, INK_DARK, 46, 13)
	bn.pressed.connect(func():
		core.new_game(int(Time.get_unix_time_from_system()) & 0x7FFFFFFF)
		core.save_game_file()
		_hide_modals()
		world.reset_default_view()
		_refresh_hud()
		world.queue_redraw()
	)
	vb.add_child(bn)
