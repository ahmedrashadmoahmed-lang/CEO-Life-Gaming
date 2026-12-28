extends Node
## Main GameController for CEO Empire (إمبراطورية CEO) — Godot 4 SimCity G1 Vertical Slice.
## Implements studio-ui-designer's exact RTL zero-scroll mobile layout (390x844 / 360x740 / 1366x768):
##   TopHUD (48px) | Full-bleed Isometric TileMap (WorldController) | BuildDock (56px, RTL arrow ◀)
##   On-demand BottomSheets: TileInspector, BuildPalette + 2-tap GhostPreview, ProjectsSheet,
##   WeeklyReport (<=3 causal lines + MBA chip), NotebookDrawer, and 4-part TheoryCardDialog.

var core: EconomyCore
var world: WorldController
var custom_font: Font = null

# UI references
var start_overlay: Control
var btn_resume: Button
var top_hud: PanelContainer
var build_dock: PanelContainer
var safe_margin: MarginContainer
var lbl_week_ap: Label
var lbl_energy: Label
var lbl_corp: Label
var lbl_pers: Label
var lbl_nb_badge: Label
var toast_label: Label
var toast_timer: float = 0.0

var sheet_scrim: ColorRect
var tile_inspector: PanelContainer
var build_palette: PanelContainer
var projects_sheet: PanelContainer
var weekly_report: PanelContainer
var notebook_drawer: PanelContainer
var modal_scrim: ColorRect
var theory_dialog: PanelContainer
var quarter_dialog: PanelContainer

var active_build_id: String = ""
var pending_build_tile := Vector2i(-1, -1)
var demolish_armed := false
var inspected_tile := Vector2i(-1, -1)

# Warm sunlit palette (WCAG >= 4.8:1 verified by studio-ui-designer)
const BG_CREAM := Color("#FBF7F0")
const INK_DARK := Color("#14213D")
const INK_MUTED := Color("#475569")
const PRIMARY_TEAL := Color("#0F766E")
const GOOD_GREEN := Color("#15803D")
const BAD_RED := Color("#B91C1C")
const AMBER_BG := Color("#FEF3C7")
const AMBER_INK := Color("#78350F")
const AMBER_BORDER := Color("#B45309")
const BORDER_WARM := Color("#D6CBB8")


func _ready() -> void:
	get_tree().set_quit_on_go_back(false)
	_load_arabic_font()
	core = EconomyCore.new()
	core.new_game(424242)

	_build_scene_tree()
	_apply_safe_area()
	get_viewport().size_changed.connect(_apply_safe_area)

	world.setup(core)
	_refresh_hud()


func _process(delta: float) -> void:
	if toast_timer > 0.0:
		toast_timer -= delta
		if toast_timer <= 0.0 and toast_label:
			toast_label.visible = false


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		if theory_dialog and theory_dialog.visible:
			_hide_modals()
		elif notebook_drawer and notebook_drawer.visible:
			notebook_drawer.visible = false
			sheet_scrim.visible = false
		elif weekly_report and weekly_report.visible:
			_hide_sheets()
		elif projects_sheet and projects_sheet.visible or build_palette and build_palette.visible or tile_inspector and tile_inspector.visible:
			_hide_sheets()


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


func _style_label(lbl: Label, size: int = 14, col: Color = INK_DARK, align: int = HORIZONTAL_ALIGNMENT_RIGHT) -> void:
	if custom_font:
		lbl.add_theme_font_override("font", custom_font)
	lbl.add_theme_font_size_override("font_size", size)
	lbl.add_theme_color_override("font_color", col)
	lbl.horizontal_alignment = align


func _make_button(txt: String, bg: Color = Color("#F2ECE0"), fg: Color = INK_DARK, min_h: int = 48, font_sz: int = 14) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(48, min_h)
	if custom_font:
		b.add_theme_font_override("font", custom_font)
	b.add_theme_font_size_override("font_size", font_sz)
	b.add_theme_color_override("font_color", fg)
	b.add_theme_color_override("font_hover_color", fg)
	b.add_theme_color_override("font_pressed_color", fg)
	b.add_theme_stylebox_override("normal", _make_style(bg, BORDER_WARM, 10, 1, 8))
	b.add_theme_stylebox_override("hover", _make_style(bg.lightened(0.06), PRIMARY_TEAL, 10, 2, 8))
	b.add_theme_stylebox_override("pressed", _make_style(bg.darkened(0.08), PRIMARY_TEAL, 10, 2, 8))
	b.add_theme_stylebox_override("disabled", _make_style(Color("#E5DFD5"), BORDER_WARM, 10, 1, 8))
	b.add_theme_color_override("font_disabled_color", Color("#94A3B8"))
	return b


func _build_scene_tree() -> void:
	# 1. Isometric World Layer
	world = WorldController.new()
	world.name = "WorldRoot"
	world.label_font = custom_font
	world.tile_tapped.connect(_on_tile_tapped)
	add_child(world)

	# 2. HUD Layer (TopHUD 48px + Spacer + BuildDock 56px)
	var hud_layer := CanvasLayer.new()
	hud_layer.layer = 10
	add_child(hud_layer)

	var ui_root := Control.new()
	ui_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui_root.layout_direction = Control.LAYOUT_DIRECTION_RTL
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

	# TopHUD (strictly 48px)
	top_hud = PanelContainer.new()
	top_hud.custom_minimum_size = Vector2(0, 48)
	top_hud.add_theme_stylebox_override("panel", _make_style(BG_CREAM, BORDER_WARM, 0, 1, 4))
	top_hud.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(top_hud)

	var top_h := HBoxContainer.new()
	top_h.add_theme_constant_override("separation", 4)
	top_hud.add_child(top_h)

	lbl_week_ap = _add_hud_cell(top_h, 1.25, "أ1·25س / 6AP")
	lbl_energy = _add_hud_cell(top_h, 0.78, "طاقة 85%")
	lbl_corp = _add_hud_cell(top_h, 1.0, "شركة 190K")
	lbl_pers = _add_hud_cell(top_h, 0.9, "شخصي 25K")

	var btn_nb := _make_button("دفتر", Color("#EFE7D9"), INK_DARK, 40, 12)
	btn_nb.custom_minimum_size = Vector2(54, 40)
	btn_nb.pressed.connect(_open_notebook)
	top_h.add_child(btn_nb)
	lbl_nb_badge = lbl_pers

	# Spacer lets touch pass cleanly to Camera2D / isometric grid
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	spacer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	main_v.add_child(spacer)

	toast_label = Label.new()
	toast_label.visible = false
	toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	toast_label.add_theme_stylebox_override("normal", _make_style(INK_DARK, PRIMARY_TEAL, 10, 2, 10))
	_style_label(toast_label, 13, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER)
	main_v.add_child(toast_label)

	# BuildDock (strictly 56px, RTL arrow ◀ on End Week)
	build_dock = PanelContainer.new()
	build_dock.custom_minimum_size = Vector2(0, 56)
	build_dock.add_theme_stylebox_override("panel", _make_style(BG_CREAM, BORDER_WARM, 0, 1, 4))
	build_dock.mouse_filter = Control.MOUSE_FILTER_STOP
	main_v.add_child(build_dock)

	var dock_h := HBoxContainer.new()
	dock_h.add_theme_constant_override("separation", 4)
	build_dock.add_child(dock_h)

	var btn_land := _make_button("أرض", Color("#F2ECE0"), INK_DARK, 48, 13)
	btn_land.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_land.pressed.connect(func(): _enter_mode("buy_land"))
	dock_h.add_child(btn_land)

	var btn_build := _make_button("بناء", Color("#F2ECE0"), INK_DARK, 48, 13)
	btn_build.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_build.pressed.connect(_open_build_palette)
	dock_h.add_child(btn_build)

	var btn_upg := _make_button("تطوير", Color("#F2ECE0"), INK_DARK, 48, 13)
	btn_upg.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_upg.pressed.connect(func(): _enter_mode("upgrade"))
	dock_h.add_child(btn_upg)

	var btn_proj := _make_button("المشاريع", Color("#F2ECE0"), INK_DARK, 48, 12)
	btn_proj.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_proj.pressed.connect(_open_projects_sheet)
	dock_h.add_child(btn_proj)

	var btn_end := _make_button("إنهاء الأسبوع «", PRIMARY_TEAL, Color.WHITE, 48, 12)
	btn_end.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	btn_end.size_flags_stretch_ratio = 1.45
	btn_end.pressed.connect(_on_end_week)
	dock_h.add_child(btn_end)

	# 3. Sheet Layer (BottomSheets on demand)
	var sheet_layer := CanvasLayer.new()
	sheet_layer.layer = 15
	add_child(sheet_layer)

	var sheet_root := Control.new()
	sheet_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_root.layout_direction = Control.LAYOUT_DIRECTION_RTL
	sheet_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheet_layer.add_child(sheet_root)

	sheet_scrim = ColorRect.new()
	sheet_scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_scrim.color = Color(0.06, 0.09, 0.16, 0.45)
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
	projects_sheet = _create_sheet_panel(sheet_anchor)
	weekly_report = _create_sheet_panel(sheet_anchor)

	var dock_res := Control.new()
	dock_res.custom_minimum_size = Vector2(0, 58)
	dock_res.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sheet_anchor.add_child(dock_res)

	notebook_drawer = _create_sheet_panel(sheet_anchor)

	# 4. Modal Layer (Theory Card + Quarter End + Start Screen)
	var modal_layer := CanvasLayer.new()
	modal_layer.layer = 20
	add_child(modal_layer)

	var modal_root := Control.new()
	modal_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal_root.layout_direction = Control.LAYOUT_DIRECTION_RTL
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

	theory_dialog = PanelContainer.new()
	theory_dialog.visible = false
	theory_dialog.custom_minimum_size = Vector2(350, 0)
	theory_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, AMBER_BORDER, 16, 2, 16))
	center_m.add_child(theory_dialog)

	quarter_dialog = PanelContainer.new()
	quarter_dialog.visible = false
	quarter_dialog.custom_minimum_size = Vector2(350, 0)
	quarter_dialog.add_theme_stylebox_override("panel", _make_style(BG_CREAM, PRIMARY_TEAL, 16, 2, 16))
	center_m.add_child(quarter_dialog)

	_build_start_overlay(modal_root)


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
	_style_label(lbl, 12, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	parent.add_child(lbl)
	return lbl


func _build_start_overlay(modal_root: Control) -> void:
	start_overlay = ColorRect.new()
	start_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	start_overlay.color = Color(0.95, 0.92, 0.86, 0.94)
	modal_root.add_child(start_overlay)

	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	start_overlay.add_child(cc)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(342, 0)
	card.add_theme_stylebox_override("panel", _make_style(BG_CREAM, AMBER_BORDER, 18, 2, 22))
	cc.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	card.add_child(vb)

	var badge := Label.new()
	badge.text = "نسخة Godot 4 · شبكة SimCity"
	badge.add_theme_stylebox_override("normal", _make_style(AMBER_BG, AMBER_BORDER, 999, 1, 6))
	_style_label(badge, 12, AMBER_INK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(badge)

	var title := Label.new()
	title.text = "إمبراطورية CEO"
	_style_label(title, 30, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(title)

	var sub := Label.new()
	sub.text = "عمرك 25 سنة، أعزب. اشترِ أراضٍ على شبكة 12×12، ابنِ مخازن ومعارض صيانة ومكاتب مبيعات، وأدِر مستخلصات «الخط الأزرق» بفصل تام بين ذمة الشركة وذمتك."
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(sub, 14, INK_MUTED, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(sub)

	var btn_start := _make_button("ابدأ الإمبراطورية", PRIMARY_TEAL, Color.WHITE, 50, 16)
	btn_start.pressed.connect(func():
		core.new_game(int(Time.get_unix_time_from_system()) & 0x7FFFFFFF)
		core.save_game_file()
		start_overlay.visible = false
		world.center_on_tile(6, 6, 0.56 if get_viewport().get_visible_rect().size.x < 600 else 0.88)
		_refresh_hud()
		world.queue_redraw()
	)
	vb.add_child(btn_start)

	btn_resume = _make_button("استكمال الجولة المحفوظة", Color("#EFE7D9"), INK_DARK, 48, 14)
	btn_resume.visible = FileAccess.file_exists(EconomyCore.SAVE_PATH)
	btn_resume.pressed.connect(func():
		if core.load_game_file():
			start_overlay.visible = false
			world.center_on_tile(6, 6, 0.56 if get_viewport().get_visible_rect().size.x < 600 else 0.88)
			_refresh_hud()
			world.queue_redraw()
	)
	vb.add_child(btn_resume)


func _apply_safe_area() -> void:
	if safe_margin == null or world == null:
		return
	var sa := DisplayServer.get_display_safe_area()
	var win_sz := DisplayServer.window_get_size()
	var vp_sz := get_viewport().get_visible_rect().size
	var top_pad := 0
	var bot_pad := 0
	if OS.has_feature("mobile") and win_sz.y > 0:
		var scale_y := vp_sz.y / maxf(1.0, float(win_sz.y))
		top_pad = maxi(0, int(sa.position.y * scale_y))
		bot_pad = maxi(0, int((win_sz.y - (sa.position.y + sa.size.y)) * scale_y))
	safe_margin.add_theme_constant_override("margin_top", top_pad)
	safe_margin.add_theme_constant_override("margin_bottom", bot_pad)
	world.adjust_camera_offset(float(top_pad + 48), float(bot_pad + 56))


func _show_toast(msg: String) -> void:
	toast_label.text = msg
	toast_label.visible = true
	toast_timer = 3.2


func _refresh_hud() -> void:
	lbl_week_ap.text = "أ%d·%dس | %d/%dAP" % [mini(core.week, core.max_weeks), core.age, core.ap, core.ap_max]
	lbl_energy.text = "طاقة %d%%" % core.energy
	lbl_corp.text = "شركة %s" % EconomyCore.fmt_money(core.company_cash)
	lbl_pers.text = "شخصي %s" % EconomyCore.fmt_money(core.personal_cash)


func _hide_sheets() -> void:
	tile_inspector.visible = false
	build_palette.visible = false
	projects_sheet.visible = false
	weekly_report.visible = false
	notebook_drawer.visible = false
	sheet_scrim.visible = false
	demolish_armed = false
	world.set_mode("inspect")


func _hide_modals() -> void:
	theory_dialog.visible = false
	quarter_dialog.visible = false
	modal_scrim.visible = false


func _enter_mode(m: String) -> void:
	_hide_sheets()
	world.set_mode(m)
	_show_toast("المس أي قطعة مميّزة على الخريطة" if m == "buy_land" else "المس مبنى لترقيته إلى المستوى التالي")


func _on_tile_tapped(tx: int, ty: int) -> void:
	if start_overlay.visible:
		return
	if world.mode == "build" and active_build_id != "":
		pending_build_tile = Vector2i(tx, ty)
		_refresh_build_palette_bar()
		return
	inspected_tile = Vector2i(tx, ty)
	demolish_armed = false
	_open_tile_inspector(tx, ty)


func _clear_children(c: Control) -> void:
	for ch in c.get_children():
		ch.queue_free()


func _open_tile_inspector(tx: int, ty: int) -> void:
	_hide_sheets()
	var t := core.get_tile(tx, ty)
	if t.is_empty():
		return
	_clear_children(tile_inspector)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	tile_inspector.add_child(vb)

	var head := HBoxContainer.new()
	vb.add_child(head)
	var b_id := str(t["building"])
	var z := str(t["zone"])
	var bdefs: Dictionary = core.config.get("buildings", {})
	var title_txt := "أرض منطقة " + z
	if b_id == "site":
		title_txt = "موقع «الخط الأزرق» (S0)"
	elif b_id != "" and bdefs.has(b_id):
		title_txt = str(bdefs[b_id]["name"]) + " (م" + str(t["level"]) + ")"
	elif z == "R": title_txt = "طريق رئيسي"
	elif z == "W": title_txt = "مسطح مائي"
	elif z == "G": title_txt = "حديقة عامة"
	elif z == "K": title_txt = "أرض منافس (مقفولة في G1)"

	var lbl_t := Label.new()
	lbl_t.text = title_txt
	lbl_t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_style_label(lbl_t, 16, INK_DARK)
	head.add_child(lbl_t)

	var btn_x := _make_button("×", Color("#EFE7D9"), INK_DARK, 38, 16)
	btn_x.custom_minimum_size = Vector2(40, 38)
	btn_x.pressed.connect(_hide_sheets)
	head.add_child(btn_x)

	# Adjacency badges
	var adj_target := b_id
	if adj_target != "":
		var notes := core.preview_adjacency(adj_target, maxi(1, int(t["level"])), tx, ty)
		for n in notes:
			var nl := Label.new()
			nl.text = ("+ " if n["good"] else "! ") + str(n["text"])
			nl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_style_label(nl, 12, GOOD_GREEN if n["good"] else BAD_RED)
			vb.add_child(nl)

	# Context-specific action buttons
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	vb.add_child(row)

	if str(t["owner"]) == "none" and z in ["A", "B", "C"]:
		var lp := core.get_land_price(tx, ty)
		var info := Label.new()
		info.text = ("السعر: " + EconomyCore.fmt_money(int(lp["price"])) + " · 1 AP") if lp["ok"] else str(lp["reason"])
		_style_label(info, 13, INK_MUTED)
		vb.add_child(info)
		var btn_buy := _make_button("شراء الأرض", PRIMARY_TEAL, Color.WHITE, 48, 14)
		btn_buy.disabled = (not lp["ok"]) or core.company_cash < int(lp["price"]) or core.ap < 1
		btn_buy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_buy.pressed.connect(func():
			var res := core.buy_land(tx, ty)
			_show_toast(str(res["msg"]))
			core.save_game_file()
			_refresh_hud()
			world.queue_redraw()
			_hide_sheets()
		)
		row.add_child(btn_buy)
	elif str(t["owner"]) == "player" and b_id == "":
		var btn_b := _make_button("اختر مبنى للبناء", PRIMARY_TEAL, Color.WHITE, 48, 14)
		btn_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_b.pressed.connect(func():
			pending_build_tile = Vector2i(tx, ty)
			_open_build_palette()
		)
		row.add_child(btn_b)

		var btn_sell := _make_button("بيع الأرض (75%)", Color("#FEE2E2"), BAD_RED, 48, 13)
		btn_sell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_sell.pressed.connect(func():
			if not demolish_armed:
				demolish_armed = true
				btn_sell.text = "تأكيد البيع؟"
				return
			var res := core.sell_unbuilt_land(tx, ty)
			_show_toast(str(res["msg"]))
			core.save_game_file()
			_refresh_hud()
			world.queue_redraw()
			_hide_sheets()
		)
		row.add_child(btn_sell)
	elif str(t["owner"]) == "player" and b_id != "" and b_id != "site":
		var uchk := core.can_upgrade_tile(tx, ty)
		var utxt := ("ترقية م%d (%s · %dAP)" % [int(uchk["next_lv"]), EconomyCore.fmt_money(int(uchk["cost"])), int(uchk["ap"])]) if uchk["ok"] else str(uchk["reason"])
		var btn_u := _make_button(utxt, PRIMARY_TEAL, Color.WHITE, 48, 13)
		btn_u.disabled = not uchk["ok"]
		btn_u.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_u.pressed.connect(func():
			var res := core.upgrade_tile(tx, ty)
			_show_toast(str(res["msg"]))
			core.save_game_file()
			_refresh_hud()
			world.queue_redraw()
			_hide_sheets()
		)
		row.add_child(btn_u)
	elif b_id == "site":
		var s0: Dictionary = core.sites[0]
		var slbl := Label.new()
		slbl.text = "إنجاز: %d%% · مستخلصات: %d/3 · غطاء LG محجوز: %s" % [int(s0["progress"]), int(s0["ipcs_issued"]), EconomyCore.fmt_money(int(s0["lg_locked"]))]
		_style_label(slbl, 13, INK_MUTED)
		vb.add_child(slbl)
		var btn_insp := _make_button("تفقد الموقع (+6% إنجاز)", PRIMARY_TEAL, Color.WHITE, 48, 14)
		btn_insp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_insp.pressed.connect(func():
			var res := core.inspect_site_action("S0")
			_show_toast(str(res["msg"]))
			core.save_game_file()
			_refresh_hud()
			world.queue_redraw()
			_hide_sheets()
		)
		row.add_child(btn_insp)

	tile_inspector.visible = true


func _open_build_palette() -> void:
	_hide_sheets()
	active_build_id = "warehouse"
	world.set_mode("build", active_build_id)
	_refresh_build_palette_bar()
	build_palette.visible = true


func _refresh_build_palette_bar() -> void:
	_clear_children(build_palette)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	build_palette.add_child(vb)

	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 6)
	vb.add_child(head)

	if pending_build_tile.x >= 0 and active_build_id != "":
		var chk := core.can_place_building(active_build_id, pending_build_tile.x, pending_build_tile.y)
		var btn_ok := _make_button("تأكيد البناء" if chk["ok"] else str(chk["reason"]), PRIMARY_TEAL if chk["ok"] else BAD_RED, Color.WHITE, 44, 13)
		btn_ok.disabled = not chk["ok"]
		btn_ok.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn_ok.pressed.connect(func():
			var res := core.build_on_tile(active_build_id, pending_build_tile.x, pending_build_tile.y)
			_show_toast(str(res["msg"]))
			pending_build_tile = Vector2i(-1, -1)
			core.save_game_file()
			_refresh_hud()
			_hide_sheets()
		)
		head.add_child(btn_ok)
		var btn_cancel := _make_button("إلغاء", Color("#EFE7D9"), INK_DARK, 44, 13)
		btn_cancel.pressed.connect(_hide_sheets)
		head.add_child(btn_cancel)
	else:
		var lbl := Label.new()
		lbl.text = "اختر مبنى ثم المس أرضًا مملوكة فارغة"
		lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_style_label(lbl, 13, INK_DARK)
		head.add_child(lbl)
		var bx := _make_button("×", Color("#EFE7D9"), INK_DARK, 38, 15)
		bx.custom_minimum_size = Vector2(40, 38)
		bx.pressed.connect(_hide_sheets)
		head.add_child(bx)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	vb.add_child(row)
	var choices := [
		["warehouse", "مخزن\n32K"],
		["showroom", "معرض صيانة\n48K"],
		["sales_office", "مبيعات\n35K"]
	]
	for ch in choices:
		var id: String = ch[0]
		var sel := (id == active_build_id)
		var cb := _make_button(ch[1], AMBER_BG if sel else Color("#F2ECE0"), AMBER_INK if sel else INK_DARK, 58, 12)
		cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cb.pressed.connect(func():
			active_build_id = id
			world.set_mode("build", id)
			_refresh_build_palette_bar()
		)
		row.add_child(cb)


func _open_projects_sheet() -> void:
	_hide_sheets()
	_clear_children(projects_sheet)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	projects_sheet.add_child(vb)

	var head := HBoxContainer.new()
	vb.add_child(head)
	var ht := Label.new()
	ht.text = "المشاريع والعمليات المالية"
	ht.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_style_label(ht, 16, INK_DARK)
	head.add_child(ht)
	var bx := _make_button("×", Color("#EFE7D9"), INK_DARK, 38, 15)
	bx.custom_minimum_size = Vector2(40, 38)
	bx.pressed.connect(_hide_sheets)
	head.add_child(bx)

	var s0: Dictionary = core.sites[0]
	var sl := Label.new()
	sl.text = "الخط الأزرق: %d%% · مستخلصات %d/3 · محجوز LG: %s · أرباح محتجزة: %s" % [
		int(s0["progress"]), int(s0["ipcs_issued"]),
		EconomyCore.fmt_money(core.lg_restricted_cash),
		EconomyCore.fmt_money(core.retained_earnings)
	]
	sl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(sl, 13, INK_MUTED)
	vb.add_child(sl)

	if not core.vo_pending.is_empty():
		var vr := HBoxContainer.new()
		vr.add_theme_constant_override("separation", 6)
		vb.add_child(vr)
		var b_acc := _make_button("قبول VO (+" + EconomyCore.fmt_money(int(core.vo_pending["value"])) + ")", PRIMARY_TEAL, Color.WHITE, 46, 13)
		b_acc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b_acc.pressed.connect(func():
			var r := core.resolve_vo_decision(true)
			_show_toast(str(r["msg"]))
			_refresh_hud()
			_hide_sheets()
		)
		vr.add_child(b_acc)
		var b_rej := _make_button("رفض VO", Color("#FEE2E2"), BAD_RED, 46, 13)
		b_rej.pressed.connect(func():
			var r := core.resolve_vo_decision(false)
			_show_toast(str(r["msg"]))
			_refresh_hud()
			_hide_sheets()
		)
		vr.add_child(b_rej)

	var act_row := HBoxContainer.new()
	act_row.add_theme_constant_override("separation", 6)
	vb.add_child(act_row)

	var b_rest := _make_button("راحة (500ج)", Color("#F2ECE0"), INK_DARK, 46, 12)
	b_rest.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_rest.pressed.connect(func():
		var r := core.rest_action()
		_show_toast(str(r["msg"]))
		core.save_game_file()
		_refresh_hud()
		_hide_sheets()
	)
	act_row.add_child(b_rest)

	var b_eq := _make_button("حقن 10K", Color("#F2ECE0"), INK_DARK, 46, 12)
	b_eq.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_eq.pressed.connect(func():
		var r := core.inject_owner_equity(10000)
		_show_toast(str(r["msg"]))
		core.save_game_file()
		_refresh_hud()
		_hide_sheets()
	)
	act_row.add_child(b_eq)

	var b_div := _make_button("توزيع أرباح", AMBER_BG, AMBER_INK, 46, 12)
	b_div.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_div.pressed.connect(func():
		var r := core.pay_dividend(15000)
		_show_toast(str(r["msg"]))
		core.save_game_file()
		_refresh_hud()
		_hide_sheets()
	)
	act_row.add_child(b_div)

	sheet_scrim.visible = true
	projects_sheet.visible = true


func _on_end_week() -> void:
	_hide_sheets()
	var res := core.end_week()
	if not res["ok"]:
		return
	core.save_game_file()
	_refresh_hud()
	world.queue_redraw()
	_open_weekly_report(res)


func _open_weekly_report(res: Dictionary) -> void:
	_clear_children(weekly_report)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	weekly_report.add_child(vb)

	var ht := Label.new()
	ht.text = "تقرير الأسبوع %d · صافي التغير: %s" % [int(res["week_ended"]), EconomyCore.fmt_money(int(res["delta_cash"]))]
	_style_label(ht, 16, INK_DARK)
	vb.add_child(ht)

	var rep: Array = res.get("report", [])
	for item in rep.slice(0, 3):
		var box := PanelContainer.new()
		var col := GOOD_GREEN if item["sev"] == "good" else (BAD_RED if item["sev"] == "bad" else AMBER_BORDER)
		box.add_theme_stylebox_override("panel", _make_style(Color("#F3ECE0"), col, 10, 2, 8))
		vb.add_child(box)
		var iv := VBoxContainer.new()
		iv.add_theme_constant_override("separation", 4)
		box.add_child(iv)
		var txt := Label.new()
		txt.text = str(item["tag"]) + ": " + str(item["text"])
		txt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(txt, 13, INK_DARK)
		iv.add_child(txt)
		var tid := str(item["theory_id"])
		var th: Dictionary = core.theories_by_id.get(tid, {})
		var chip := _make_button("• نظرية: " + str(th.get("name", tid)) + " — اضغط للتفاصيل", AMBER_BG, AMBER_INK, 40, 12)
		chip.pressed.connect(func(): _open_theory_modal(tid))
		iv.add_child(chip)

	var btn_next := _make_button("عرض نتيجة الربع" if res["game_over"] else ("متابعة الأسبوع " + str(core.week)), PRIMARY_TEAL, Color.WHITE, 48, 14)
	btn_next.pressed.connect(func():
		_hide_sheets()
		if core.game_over:
			_open_quarter_end()
	)
	vb.add_child(btn_next)
	sheet_scrim.visible = true
	weekly_report.visible = true


func _open_theory_modal(tid: String) -> void:
	var th: Dictionary = core.theories_by_id.get(tid, {})
	if th.is_empty():
		return
	_clear_children(theory_dialog)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	theory_dialog.add_child(vb)

	var sub := Label.new()
	sub.text = str(th.get("subj", "")) + " · " + str(th.get("en", ""))
	_style_label(sub, 12, AMBER_INK)
	vb.add_child(sub)

	var t := Label.new()
	t.text = str(th.get("name", tid))
	_style_label(t, 20, INK_DARK)
	vb.add_child(t)

	var d := Label.new()
	d.text = str(th.get("desc", ""))
	d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(d, 13, INK_MUTED)
	vb.add_child(d)

	for pair in [
		["الدليل الواقعي", "evidence"],
		["حدود النظرية", "limits"],
		["سوء الاستخدام الشائع", "misuse"],
		["في سوق المقاولات", "localLink"]
	]:
		var p := PanelContainer.new()
		p.add_theme_stylebox_override("panel", _make_style(Color("#F3ECE0"), BORDER_WARM, 10, 1, 8))
		vb.add_child(p)
		var pv := VBoxContainer.new()
		pv.add_theme_constant_override("separation", 2)
		p.add_child(pv)
		var ph := Label.new()
		ph.text = pair[0]
		_style_label(ph, 12, AMBER_INK)
		pv.add_child(ph)
		var pb := Label.new()
		pb.text = str(th.get(pair[1], ""))
		pb.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(pb, 13, INK_DARK)
		pv.add_child(pb)

	var btn_close := _make_button("رجوع للمدينة", PRIMARY_TEAL, Color.WHITE, 46, 14)
	btn_close.pressed.connect(_hide_modals)
	vb.add_child(btn_close)

	modal_scrim.visible = true
	theory_dialog.visible = true


func _open_notebook() -> void:
	_hide_sheets()
	_clear_children(notebook_drawer)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	notebook_drawer.add_child(vb)

	var head := HBoxContainer.new()
	vb.add_child(head)
	var ht := Label.new()
	ht.text = "دفتر الذمم (%d قيد) · النظريات (%d/40)" % [core.ledger.size(), core.seen_theories.size()]
	ht.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_style_label(ht, 14, INK_DARK)
	head.add_child(ht)
	var bx := _make_button("×", Color("#EFE7D9"), INK_DARK, 38, 15)
	bx.custom_minimum_size = Vector2(40, 38)
	bx.pressed.connect(_hide_sheets)
	head.add_child(bx)

	var meta := Label.new()
	meta.text = "الشركة: %s · LG مقيد: %s · الشخصي: %s · أرباح محتجزة: %s" % [
		EconomyCore.fmt_money(core.company_cash), EconomyCore.fmt_money(core.lg_restricted_cash),
		EconomyCore.fmt_money(core.personal_cash), EconomyCore.fmt_money(core.retained_earnings)
	]
	meta.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(meta, 12, INK_MUTED)
	vb.add_child(meta)

	var scroll := ScrollContainer.new()
	scroll.custom_minimum_size = Vector2(0, 220)
	vb.add_child(scroll)
	var lv := VBoxContainer.new()
	lv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lv.add_theme_constant_override("separation", 4)
	scroll.add_child(lv)

	for lg in core.ledger.slice(0, 12):
		var rl := Label.new()
		rl.text = "أ%d [%s] %s: %s" % [
			int(lg["week"]), ("شخصي" if lg["wallet"] == "personal" else "شركة"),
			str(lg["note"]), EconomyCore.fmt_money(int(lg["amount"]))
		]
		rl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_style_label(rl, 12, GOOD_GREEN if int(lg["amount"]) >= 0 else BAD_RED)
		lv.add_child(rl)

	sheet_scrim.visible = true
	notebook_drawer.visible = true


func _open_quarter_end() -> void:
	_clear_children(quarter_dialog)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	quarter_dialog.add_child(vb)

	var titles := {
		"legendary": "قائد إمبراطورية استثنائي",
		"thriving": "نمو متوازن ومزدهر",
		"stable": "شركة مستقرة",
		"survived": "نجوت بهامش حرج",
		"bankruptcy": "تعثر مالي (Bankruptcy)",
		"burnout_collapse": "انهيار تنفيذي وخروج قسري (Burnout)"
	}
	var key := core.outcome if core.outcome in ["bankruptcy", "burnout_collapse"] else core.rank
	var t := Label.new()
	t.text = str(titles.get(key, "نهاية الربع الأول"))
	_style_label(t, 20, INK_DARK, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(t)

	var s := Label.new()
	s.text = "صافي حقوق الملكية: %s · أرباح محتجزة: %s · الاحتراق: %d%% · مخالفات حوكمة: %d" % [
		EconomyCore.fmt_money(core.final_equity),
		EconomyCore.fmt_money(core.retained_earnings),
		core.burnout,
		core.governance_violations
	]
	s.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_style_label(s, 14, INK_MUTED, HORIZONTAL_ALIGNMENT_CENTER)
	vb.add_child(s)

	var btn_re := _make_button("جولة جديدة", PRIMARY_TEAL, Color.WHITE, 48, 15)
	btn_re.pressed.connect(func():
		_hide_modals()
		core.new_game(int(Time.get_unix_time_from_system()) & 0x7FFFFFFF)
		core.save_game_file()
		world.center_on_tile(6, 6, 0.56 if get_viewport().get_visible_rect().size.x < 600 else 0.88)
		_refresh_hud()
		world.queue_redraw()
	)
	vb.add_child(btn_re)

	modal_scrim.visible = true
	quarter_dialog.visible = true
