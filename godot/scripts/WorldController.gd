class_name WorldController
extends Node2D
## Interactive 2.5D Isometric 12x12 SimCity City Grid Renderer for CEO Empire (M2-C AAA Visual Engine).
## Features:
##   1. Procedural Terrain (isolated FastNoiseLite elevation, terrace bevels, pebbles/tufts, Nile caustics)
##   2. Golden Hour Lighting (warm sky gradient, Western sun & god-rays, directional SE violet-slate shadows)
##   3. Chase Camera + Executive CEO SUV (smooth exponential damping, focus-on-event, instant drag override)
##   4. Real Godot 4.8 CPUParticles2D System (AmbientMotes, WaterGlints, BuildDust, BuildSparks, CoinBurst)
## HARD INVARIANT: ZERO calls to core.rng anywhere in WorldController!

signal tile_tapped(tx: int, ty: int)

const TILE_W := 128.0
const TILE_H := 64.0
const HALF_W := 64.0
const HALF_H := 32.0

var core: EconomyCore = null
var textures: Dictionary = {}
var camera: Camera2D = null
var label_font: Font = null

var selected_tile := Vector2i(-1, -1)
var ghost_tile := Vector2i(-1, -1)
var ghost_building_id := ""
var mode := "inspect" # inspect | buy_land | build

# M2-C: Golden Hour Lighting
var golden_hour_intensity: float = 0.82

# M2-C: Chase Camera & Executive CEO SUV
var chase_camera_enabled: bool = false
var _cam_target_pos: Vector2 = Vector2.ZERO
var _cam_target_zoom: float = 0.56
var _focus_timer: float = 0.0
var _focus_return_pos: Vector2 = Vector2.ZERO
var _focus_return_zoom: float = 0.56
var _ceo_tile_pos: Vector2 = Vector2(5.5, 5.5)
var _ceo_goal_tile: Vector2 = Vector2(5.5, 5.5)
var _ceo_patrol_leg: int = 0
var _ceo_idle_wait: float = 0.0

# M2-C: Procedural Terrain Noise (strictly isolated from core.rng!)
var _terrain_noise: FastNoiseLite = null
var _detail_noise: FastNoiseLite = null

# M2-C: Procedural Soft Particle Texture & Emitters
var _particle_tex: ImageTexture = null
var _fx_ambient_motes: CPUParticles2D = null
var _fx_water_glints: CPUParticles2D = null
var _fx_build_dust: CPUParticles2D = null
var _fx_build_sparks: CPUParticles2D = null
var _fx_coin_burst: CPUParticles2D = null

var _dragging := false
var _drag_moved := false
var _drag_start := Vector2.ZERO
var _last_drag := Vector2.ZERO
var _touches: Dictionary = {}
var _last_pinch_dist := 0.0
var _last_tap_ms := 0
var _last_tap_tile := Vector2i(-1, -1)
var _anim_t: float = 0.0
var is_rtl_ui: bool = true
var _build_fx_tile := Vector2i(-1, -1)
var _build_fx_timer: float = 0.0
var _float_fx: Array = []

const COL_A := Color(0.92, 0.84, 0.70)
const COL_A_OWN := Color(0.76, 0.85, 0.62)
const COL_A_PLUS := Color(0.95, 0.86, 0.60) # Flagship waterfront A+
const COL_B := Color(0.87, 0.80, 0.66)
const COL_B_OWN := Color(0.71, 0.82, 0.59)
const COL_C := Color(0.80, 0.73, 0.61)
const COL_C_OWN := Color(0.67, 0.78, 0.56)
const COL_ROAD := Color(0.23, 0.24, 0.29)
const COL_ROAD_DASH := Color(0.98, 0.80, 0.36)
const COL_WATER := Color(0.12, 0.47, 0.65)
const COL_PARK := Color(0.38, 0.60, 0.31)
const COL_RIVAL := Color(0.55, 0.47, 0.41)
const COL_SITE_PAD := Color(0.78, 0.63, 0.42)
const COL_GRID_LINE := Color(0.24, 0.19, 0.14, 0.11)
const COL_SUN_TINT := Color(1.03, 0.99, 0.93, 1.0)


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("#E6C99E"))
	_init_terrain_noise()
	_load_textures()
	_init_particles()
	camera = Camera2D.new()
	camera.name = "WorldCamera"
	camera.position_smoothing_enabled = false
	add_child(camera)
	reset_default_view()


func _init_terrain_noise() -> void:
	_terrain_noise = FastNoiseLite.new()
	_terrain_noise.seed = 1337
	_terrain_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_terrain_noise.frequency = 0.24
	_terrain_noise.fractal_octaves = 3

	_detail_noise = FastNoiseLite.new()
	_detail_noise.seed = 7331
	_detail_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_detail_noise.frequency = 0.55


func get_tile_elevation(x: int, y: int) -> float:
	## Deterministic organic elevation in [0.0, 1.0]. Water & Roads stay flat at 0.0.
	if core != null:
		var t := core.get_tile(x, y)
		var z := str(t.get("zone", ""))
		if z == "W" or z == "R":
			return 0.0
	if _terrain_noise == null:
		_init_terrain_noise()
	var n := _terrain_noise.get_noise_2d(float(x), float(y)) * 0.5 + 0.5
	# Gently slope down toward the Nile corner (x <= 2, y <= 3) and rise slightly outward
	var dist_nile := clampf((float(x) + float(y) - 3.0) / 14.0, 0.0, 1.0)
	return clampf(n * 0.65 + dist_nile * 0.35, 0.0, 1.0)


func _create_radial_glow_tex() -> ImageTexture:
	var sz := 32
	var img := Image.create(sz, sz, false, Image.FORMAT_RGBA8)
	var half := float(sz - 1) * 0.5
	for y in range(sz):
		for x in range(sz):
			var dx := (float(x) - half) / half
			var dy := (float(y) - half) / half
			var d := sqrt(dx * dx + dy * dy)
			var a := clampf(1.0 - d, 0.0, 1.0)
			a = a * a
			img.set_pixel(x, y, Color(1.0, 1.0, 1.0, a))
	return ImageTexture.create_from_image(img)


func _init_particles() -> void:
	_particle_tex = _create_radial_glow_tex()

	# 1. Continuous sunlit golden-hour dust motes drifting across the city
	_fx_ambient_motes = CPUParticles2D.new()
	_fx_ambient_motes.name = "AmbientMotes"
	_fx_ambient_motes.texture = _particle_tex
	_fx_ambient_motes.amount = 26
	_fx_ambient_motes.lifetime = 6.0
	_fx_ambient_motes.preprocess = 2.0
	_fx_ambient_motes.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
	_fx_ambient_motes.emission_rect_extents = Vector2(560, 320)
	_fx_ambient_motes.position = Vector2(0, 340)
	_fx_ambient_motes.direction = Vector2(0.8, -0.5)
	_fx_ambient_motes.spread = 35.0
	_fx_ambient_motes.gravity = Vector2(0, -4)
	_fx_ambient_motes.initial_velocity_min = 10.0
	_fx_ambient_motes.initial_velocity_max = 26.0
	_fx_ambient_motes.scale_amount_min = 0.22
	_fx_ambient_motes.scale_amount_max = 0.48
	var mote_grad := Gradient.new()
	mote_grad.offsets = PackedFloat32Array([0.0, 0.35, 0.75, 1.0])
	mote_grad.colors = PackedColorArray([Color(1.0, 0.92, 0.68, 0.0), Color(1.0, 0.90, 0.60, 0.55), Color(1.0, 0.86, 0.50, 0.40), Color(1.0, 0.85, 0.45, 0.0)])
	_fx_ambient_motes.color_ramp = mote_grad
	_fx_ambient_motes.z_index = 4
	add_child(_fx_ambient_motes)

	# 2. Nile water golden shimmer glints
	_fx_water_glints = CPUParticles2D.new()
	_fx_water_glints.name = "WaterGlints"
	_fx_water_glints.texture = _particle_tex
	_fx_water_glints.amount = 12
	_fx_water_glints.lifetime = 2.4
	_fx_water_glints.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
	_fx_water_glints.emission_rect_extents = Vector2(150, 75)
	_fx_water_glints.position = tile_to_iso(1.8, 1.8) + Vector2(0, 24)
	_fx_water_glints.gravity = Vector2.ZERO
	_fx_water_glints.initial_velocity_min = 2.0
	_fx_water_glints.initial_velocity_max = 8.0
	_fx_water_glints.scale_amount_min = 0.18
	_fx_water_glints.scale_amount_max = 0.38
	var glint_grad := Gradient.new()
	glint_grad.offsets = PackedFloat32Array([0.0, 0.5, 1.0])
	glint_grad.colors = PackedColorArray([Color(1.0, 0.96, 0.80, 0.0), Color(1.0, 0.94, 0.72, 0.72), Color(1.0, 0.96, 0.80, 0.0)])
	_fx_water_glints.color_ramp = glint_grad
	_fx_water_glints.z_index = 3
	add_child(_fx_water_glints)

	# 3. One-shot Construction Dust
	_fx_build_dust = CPUParticles2D.new()
	_fx_build_dust.name = "BuildDust"
	_fx_build_dust.texture = _particle_tex
	_fx_build_dust.one_shot = true
	_fx_build_dust.emitting = false
	_fx_build_dust.explosiveness = 0.85
	_fx_build_dust.amount = 18
	_fx_build_dust.lifetime = 1.1
	_fx_build_dust.emission_shape = CPUParticles2D.EMISSION_SHAPE_SPHERE
	_fx_build_dust.emission_sphere_radius = 22.0
	_fx_build_dust.direction = Vector2(0, -1)
	_fx_build_dust.spread = 80.0
	_fx_build_dust.gravity = Vector2(0, -18)
	_fx_build_dust.initial_velocity_min = 24.0
	_fx_build_dust.initial_velocity_max = 65.0
	_fx_build_dust.scale_amount_min = 0.55
	_fx_build_dust.scale_amount_max = 1.25
	var dust_grad := Gradient.new()
	dust_grad.offsets = PackedFloat32Array([0.0, 0.3, 1.0])
	dust_grad.colors = PackedColorArray([Color(0.92, 0.82, 0.66, 0.78), Color(0.86, 0.76, 0.58, 0.50), Color(0.86, 0.76, 0.58, 0.0)])
	_fx_build_dust.color_ramp = dust_grad
	_fx_build_dust.z_index = 5
	add_child(_fx_build_dust)

	# 4. One-shot Golden Construction Sparks
	_fx_build_sparks = CPUParticles2D.new()
	_fx_build_sparks.name = "BuildSparks"
	_fx_build_sparks.texture = _particle_tex
	_fx_build_sparks.one_shot = true
	_fx_build_sparks.emitting = false
	_fx_build_sparks.explosiveness = 0.90
	_fx_build_sparks.amount = 16
	_fx_build_sparks.lifetime = 0.95
	_fx_build_sparks.direction = Vector2(0, -1)
	_fx_build_sparks.spread = 65.0
	_fx_build_sparks.gravity = Vector2(0, 120)
	_fx_build_sparks.initial_velocity_min = 65.0
	_fx_build_sparks.initial_velocity_max = 145.0
	_fx_build_sparks.scale_amount_min = 0.25
	_fx_build_sparks.scale_amount_max = 0.55
	var spk_grad := Gradient.new()
	spk_grad.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
	spk_grad.colors = PackedColorArray([Color("#FEF3C7"), Color("#F59E0B"), Color(0.96, 0.62, 0.04, 0.0)])
	_fx_build_sparks.color_ramp = spk_grad
	_fx_build_sparks.z_index = 6
	add_child(_fx_build_sparks)

	# 5. One-shot Coin / IPC Claim Sparkle Fountain
	_fx_coin_burst = CPUParticles2D.new()
	_fx_coin_burst.name = "CoinBurst"
	_fx_coin_burst.texture = _particle_tex
	_fx_coin_burst.one_shot = true
	_fx_coin_burst.emitting = false
	_fx_coin_burst.explosiveness = 0.90
	_fx_coin_burst.amount = 20
	_fx_coin_burst.lifetime = 1.1
	_fx_coin_burst.direction = Vector2(0, -1)
	_fx_coin_burst.spread = 52.0
	_fx_coin_burst.gravity = Vector2(0, 160)
	_fx_coin_burst.initial_velocity_min = 85.0
	_fx_coin_burst.initial_velocity_max = 175.0
	_fx_coin_burst.scale_amount_min = 0.30
	_fx_coin_burst.scale_amount_max = 0.65
	var coin_grad := Gradient.new()
	coin_grad.offsets = PackedFloat32Array([0.0, 0.5, 1.0])
	coin_grad.colors = PackedColorArray([Color("#FDE68A"), Color("#FBBF24"), Color(0.96, 0.62, 0.04, 0.0)])
	_fx_coin_burst.color_ramp = coin_grad
	_fx_coin_burst.z_index = 6
	add_child(_fx_coin_burst)


func _process(delta: float) -> void:
	_anim_t += delta
	# Gentle breathing golden-hour lighting (slightly warmer/dustier during crisis shocks)
	var shock_warm := 0.06 if (core != null and not core.active_shocks.is_empty()) else 0.0
	golden_hour_intensity = clampf(0.82 + 0.05 * sin(_anim_t * 0.45) + shock_warm, 0.0, 1.0)

	if _build_fx_timer > 0.0:
		_build_fx_timer = maxf(0.0, _build_fx_timer - delta)
	var alive_fx: Array = []
	for fx in _float_fx:
		fx["timer"] = float(fx["timer"]) - delta
		if float(fx["timer"]) > 0.0:
			alive_fx.append(fx)
	_float_fx = alive_fx

	_update_ceo_suv(delta)
	_update_camera_follow(delta)

	if core != null:
		queue_redraw()


func _update_ceo_suv(delta: float) -> void:
	var bmin := 2.0
	var bmax := 9.0
	if core != null:
		var b := core.get_map_bounds()
		bmin = float(int(b["min"]))
		bmax = float(int(b["max"]))
	var to_goal := _ceo_goal_tile - _ceo_tile_pos
	var dist := to_goal.length()
	if dist > 0.06:
		var spd := minf(dist, 1.35 * delta)
		_ceo_tile_pos += to_goal.normalized() * spd
		_ceo_idle_wait = 0.0
	else:
		_ceo_idle_wait += delta
		if _ceo_idle_wait > 1.2:
			_ceo_idle_wait = 0.0
			var waypoints := [
				Vector2(bmin + 0.8, 5.5),
				Vector2(bmax - 0.8, 5.5),
				Vector2(5.5, 5.5),
				Vector2(5.5, bmin + 0.8),
				Vector2(5.5, bmax - 0.8),
				Vector2(5.5, 5.5)
			]
			_ceo_patrol_leg = (_ceo_patrol_leg + 1) % waypoints.size()
			_ceo_goal_tile = waypoints[_ceo_patrol_leg]


func _update_camera_follow(delta: float) -> void:
	if camera == null:
		return
	if _focus_timer > 0.0:
		_focus_timer = maxf(0.0, _focus_timer - delta)
		if _focus_timer <= 0.0 and not chase_camera_enabled:
			_cam_target_pos = _focus_return_pos
			_cam_target_zoom = _focus_return_zoom
	if chase_camera_enabled and not _dragging and _focus_timer <= 0.0:
		_cam_target_pos = tile_to_iso(_ceo_tile_pos.x, _ceo_tile_pos.y) + Vector2(0, HALF_H)
	if not _dragging:
		var k := 1.0 - exp(-6.5 * delta)
		camera.position = camera.position.lerp(_cam_target_pos, k)
		var cz := lerpf(camera.zoom.x, _cam_target_zoom, k)
		camera.zoom = Vector2(cz, cz)


func toggle_chase_camera() -> bool:
	chase_camera_enabled = not chase_camera_enabled
	_focus_timer = 0.0
	if chase_camera_enabled:
		var vp := get_viewport().get_visible_rect().size if get_viewport() else Vector2(390, 844)
		_cam_target_zoom = 0.74 if vp.x < 520.0 else 1.02
		_cam_target_pos = tile_to_iso(_ceo_tile_pos.x, _ceo_tile_pos.y) + Vector2(0, HALF_H)
	else:
		var vp2 := get_viewport().get_visible_rect().size if get_viewport() else Vector2(390, 844)
		var bsize := int(core.get_map_bounds()["size"]) if core else 8
		_cam_target_zoom = (0.56 if bsize <= 8 else (0.50 if bsize <= 10 else 0.45)) if vp2.x < 520.0 else 0.88
		_cam_target_pos = tile_to_iso(5.5, 6.1) + Vector2(0, HALF_H)
	return chase_camera_enabled


func set_ceo_target(tx: float, ty: float) -> void:
	_ceo_goal_tile = Vector2(tx, ty)
	_ceo_idle_wait = 0.0


func focus_on_tile(tx: float, ty: float, duration: float = 2.0, zoom_boost: float = 0.16) -> void:
	if camera == null:
		return
	if _focus_timer <= 0.0 and not chase_camera_enabled:
		_focus_return_pos = _cam_target_pos
		_focus_return_zoom = _cam_target_zoom
	_focus_timer = maxf(0.4, duration)
	_cam_target_pos = tile_to_iso(tx, ty) + Vector2(0, HALF_H)
	_cam_target_zoom = clampf(_focus_return_zoom + zoom_boost, 0.45, 1.15)
	set_ceo_target(tx, ty)


func trigger_build_fx(tx: int, ty: int) -> void:
	_build_fx_tile = Vector2i(tx, ty)
	_build_fx_timer = 1.4
	var wp := tile_to_iso(float(tx), float(ty)) + Vector2(0, HALF_H - 10.0)
	if _fx_build_dust != null:
		_fx_build_dust.position = wp
		_fx_build_dust.restart()
	if _fx_build_sparks != null:
		_fx_build_sparks.position = wp + Vector2(0, -14.0)
		_fx_build_sparks.restart()
	focus_on_tile(float(tx), float(ty), 1.8, 0.14)
	queue_redraw()


func trigger_coin_fx(tx: float, ty: float) -> void:
	var wp := tile_to_iso(tx, ty) + Vector2(0, -24.0)
	if _fx_coin_burst != null:
		_fx_coin_burst.position = wp
		_fx_coin_burst.restart()
	set_ceo_target(tx, ty)
	queue_redraw()


func spawn_floating_text(tx: float, ty: float, text: String, col: Color = Color("#15803D")) -> void:
	_float_fx.append({
		"pos": tile_to_iso(tx, ty) + Vector2(0, -34.0),
		"text": text,
		"col": col,
		"timer": 1.8,
		"dur": 1.8
	})
	queue_redraw()


func _load_textures() -> void:
	var keys: Array[String] = [
		"hq_lv1", "hq", "hq_lv3", "warehouse", "site",
		"mega_site", "showroom", "sales_office", "empty_plot", "apartment",
		"rival_tower", "landmark_done", "palm_grove", "res_building", "comm_tower"
	]
	for k in keys:
		var path: String = "res://assets/tiles/" + k + ".png"
		if ResourceLoader.exists(path):
			var res := load(path)
			if res is Texture2D:
				textures[k] = res
				continue
		var img := Image.load_from_file(ProjectSettings.globalize_path(path))
		if img and not img.is_empty():
			textures[k] = ImageTexture.create_from_image(img)


func setup(economy: EconomyCore) -> void:
	core = economy
	queue_redraw()


func reset_default_view() -> void:
	var vp := get_viewport().get_visible_rect().size if get_viewport() else Vector2(390, 844)
	var bsize := int(core.get_map_bounds()["size"]) if core else 8
	chase_camera_enabled = false
	_focus_timer = 0.0
	if vp.x < 520.0:
		var zm := 0.52 if bsize <= 8 else (0.48 if bsize <= 10 else 0.44)
		center_on_tile(5.5, 6.1, zm, true)
	elif vp.y < 500.0:
		center_on_tile(5.6, 6.2, 0.62 if bsize <= 8 else 0.56, true)
	else:
		var zd := 0.96 if bsize <= 8 else (0.88 if bsize <= 10 else 0.84)
		center_on_tile(5.8, 5.8, zd, true)


func tile_to_iso(tx: float, ty: float) -> Vector2:
	return Vector2((tx - ty) * HALF_W, (tx + ty) * HALF_H)


func iso_to_tile(pt: Vector2) -> Vector2i:
	var gx := (pt.x / HALF_W + pt.y / HALF_H) * 0.5
	var gy := (pt.y / HALF_H - pt.x / HALF_W) * 0.5
	return Vector2i(int(floor(gx)), int(floor(gy)))


func center_on_tile(tx: float, ty: float, zoom_val: float = -1.0, instant: bool = false) -> void:
	if camera == null:
		return
	var target_p := tile_to_iso(tx, ty) + Vector2(0, HALF_H)
	_cam_target_pos = target_p
	if zoom_val > 0.0:
		_cam_target_zoom = clampf(zoom_val, 0.36, 1.15)
	if instant:
		camera.position = _cam_target_pos
		camera.zoom = Vector2(_cam_target_zoom, _cam_target_zoom)
	_focus_return_pos = _cam_target_pos
	_focus_return_zoom = _cam_target_zoom
	queue_redraw()


func adjust_camera_offset(top_inset: float, bot_inset: float) -> void:
	if camera == null:
		return
	camera.offset = Vector2(0, (bot_inset - top_inset) * 0.25)


func _cancel_auto_camera() -> void:
	chase_camera_enabled = false
	_focus_timer = 0.0
	if camera != null:
		_cam_target_pos = camera.position
		_cam_target_zoom = camera.zoom.x


func _unhandled_input(event: InputEvent) -> void:
	if camera == null:
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			_touches[event.index] = event.position
			if _touches.size() == 1:
				_drag_start = event.position
				_last_drag = event.position
				_drag_moved = false
				_dragging = true
			elif _touches.size() == 2:
				var vals := _touches.values()
				_last_pinch_dist = vals[0].distance_to(vals[1])
				_dragging = false
				_cancel_auto_camera()
		else:
			if _touches.size() == 1 and not _drag_moved and _dragging:
				_handle_tap(event.position)
			_touches.erase(event.index)
			if _touches.is_empty():
				_dragging = false
				_cam_target_pos = camera.position
				_cam_target_zoom = camera.zoom.x
	elif event is InputEventScreenDrag:
		_touches[event.index] = event.position
		if _touches.size() == 1 and _dragging:
			var delta: Vector2 = event.position - _last_drag
			if event.position.distance_to(_drag_start) > 10.0:
				_drag_moved = true
				_cancel_auto_camera()
			camera.position -= delta / camera.zoom
			_last_drag = event.position
			_clamp_camera()
			_cam_target_pos = camera.position
		elif _touches.size() == 2:
			_cancel_auto_camera()
			var vals := _touches.values()
			var dist: float = vals[0].distance_to(vals[1])
			if _last_pinch_dist > 10.0:
				var f := dist / _last_pinch_dist
				var z := clampf(camera.zoom.x * f, 0.36, 1.15)
				camera.zoom = Vector2(z, z)
				_cam_target_zoom = z
			_last_pinch_dist = dist
			queue_redraw()
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			var z := clampf(camera.zoom.x * 1.12, 0.36, 1.15)
			camera.zoom = Vector2(z, z)
			_cam_target_zoom = z
			queue_redraw()
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			var z := clampf(camera.zoom.x * 0.89, 0.36, 1.15)
			camera.zoom = Vector2(z, z)
			_cam_target_zoom = z
			queue_redraw()
		elif event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				_dragging = true
				_drag_moved = false
				_drag_start = event.position
				_last_drag = event.position
			else:
				if _dragging and not _drag_moved:
					_handle_tap(event.position)
				_dragging = false
				_cam_target_pos = camera.position
				_cam_target_zoom = camera.zoom.x
	elif event is InputEventMouseMotion and _dragging:
		var delta: Vector2 = event.position - _last_drag
		if event.position.distance_to(_drag_start) > 6.0:
			_drag_moved = true
			_cancel_auto_camera()
		camera.position -= delta / camera.zoom
		_last_drag = event.position
		_clamp_camera()
		_cam_target_pos = camera.position


func _clamp_camera() -> void:
	camera.position.x = clampf(camera.position.x, -760.0, 760.0)
	camera.position.y = clampf(camera.position.y, -40.0, 820.0)


func _handle_tap(screen_pos: Vector2) -> void:
	if core == null:
		return
	var world_pos := get_canvas_transform().affine_inverse() * screen_pos
	var tc := iso_to_tile(world_pos)
	if not core.is_tile_unlocked(tc.x, tc.y):
		return
	var now_ms := Time.get_ticks_msec()
	if tc == _last_tap_tile and now_ms - _last_tap_ms < 320:
		focus_on_tile(float(tc.x), float(tc.y), 2.0, 0.14)
	_last_tap_tile = tc
	_last_tap_ms = now_ms
	selected_tile = tc
	set_ceo_target(float(tc.x) + 0.5, float(tc.y) + 0.5)
	if mode == "build":
		ghost_tile = tc
	emit_signal("tile_tapped", tc.x, tc.y)
	queue_redraw()


func _diamond_points(tx: int, ty: int, inset: float = 0.0) -> PackedVector2Array:
	var c := tile_to_iso(float(tx), float(ty))
	return PackedVector2Array([
		c + Vector2(0, inset * 0.5),
		c + Vector2(HALF_W - inset, HALF_H),
		c + Vector2(0, TILE_H - inset * 0.5),
		c + Vector2(-HALF_W + inset, HALF_H)
	])


func _get_active_site_at(x: int, y: int) -> Dictionary:
	if core == null:
		return {}
	for s in core.sites:
		if int(s["x"]) == x and int(s["y"]) == y:
			return s
	return {}


func _is_pending_bid_at(x: int, y: int) -> bool:
	if core == null:
		return false
	for pb in core.pending_bids:
		var td: Dictionary = core._get_tender_def(str(pb["id"]))
		if not td.is_empty() and int(td["x"]) == x and int(td["y"]) == y:
			return true
	return false


func _draw_shadow_ellipse(center: Vector2, rx: float, ry: float, alpha: float = 0.22) -> void:
	var pts := PackedVector2Array()
	for i in range(16):
		var a := float(i) * TAU / 16.0
		pts.append(center + Vector2(cos(a) * rx, sin(a) * ry))
	draw_colored_polygon(pts, Color(0.14, 0.11, 0.19, alpha))


func _draw_golden_shadow(center: Vector2, rx: float, ry: float, alpha: float = 0.24) -> void:
	## Elongated directional golden-hour shadow cast South-East from Western sun.
	var sun_shift := Vector2(14.0, 6.0) * golden_hour_intensity
	_draw_shadow_ellipse(center + sun_shift, rx * 1.18, ry * 0.96, alpha * 0.62)
	_draw_shadow_ellipse(center + Vector2(3.0, 2.0), rx * 0.88, ry * 0.78, alpha * 0.72)


func _draw() -> void:
	if core == null or core.tiles.is_empty():
		return
	var font: Font = label_font if label_font else ThemeDB.fallback_font
	var cur_zoom := camera.zoom.x if camera else 0.5

	# M2-C Pillar 2: Cairo Golden Hour sky gradient (cerulean zenith -> honey horizon -> cream mist)
	# Positioned in actual camera world Y (-600..+1500) so blue-to-gold gradient frames BOTH mobile & desktop!
	var sky_pts_top := PackedVector2Array([Vector2(-2400, -1400), Vector2(2400, -1400), Vector2(2400, 390), Vector2(-2400, 390)])
	var sky_cols_top := PackedColorArray([Color("#4B7DA8"), Color("#6192B9"), Color("#EAB472"), Color("#EFC280")])
	draw_polygon(sky_pts_top, sky_cols_top)
	var sky_pts_bot := PackedVector2Array([Vector2(-2400, 390), Vector2(2400, 390), Vector2(2400, 1800), Vector2(-2400, 1800)])
	var sky_cols_bot := PackedColorArray([Color("#EFC280"), Color("#EAB472"), Color("#F5DEC0"), Color("#F3D7AC")])
	draw_polygon(sky_pts_bot, sky_cols_bot)

	# Low Western Golden Sun Disc + Soft Radial Glow framing the upper-left horizon
	var sun_pos := Vector2(-380.0, 220.0)
	var g_a := 0.16 * golden_hour_intensity
	draw_circle(sun_pos, 420.0, Color(1.0, 0.85, 0.48, g_a * 0.42))
	draw_circle(sun_pos, 230.0, Color(1.0, 0.90, 0.60, g_a * 0.72))
	draw_circle(sun_pos, 96.0, Color(1.0, 0.96, 0.82, 0.42 * golden_hour_intensity))

	# Executive 3D beveled architectural plinth around UNLOCKED Era bounds (grows 8x8 -> 10x10 -> 12x12!)
	var bounds := core.get_map_bounds()
	var bmin := int(bounds["min"])
	var bmax := int(bounds["max"])
	var top := tile_to_iso(bmin, bmin) + Vector2(0, -2)
	var right := tile_to_iso(bmax + 1, bmin) + Vector2(2, 0)
	var bot := tile_to_iso(bmax + 1, bmax + 1) + Vector2(0, 2)
	var left := tile_to_iso(bmin, bmax + 1) + Vector2(-2, 0)
	var slab_h := 42.0
	# Soft multi-layer warm-violet drop shadow under island
	draw_colored_polygon(PackedVector2Array([
		left + Vector2(-12, slab_h + 22),
		bot + Vector2(12, slab_h + 34),
		right + Vector2(28, slab_h + 22),
		top + Vector2(6, 26)
	]), Color(0.14, 0.10, 0.18, 0.18))
	# South-West sunlit golden limestone strata
	draw_colored_polygon(PackedVector2Array([left, bot, bot + Vector2(0, 14), left + Vector2(0, 14)]), Color("#C9A97E"))
	draw_colored_polygon(PackedVector2Array([left + Vector2(0, 14), bot + Vector2(0, 14), bot + Vector2(0, slab_h), left + Vector2(0, slab_h)]), Color("#8F7356"))
	# South-East shaded warm-violet limestone strata
	draw_colored_polygon(PackedVector2Array([bot, right, right + Vector2(0, 14), bot + Vector2(0, 14)]), Color("#7B695F"))
	draw_colored_polygon(PackedVector2Array([bot + Vector2(0, 14), right + Vector2(0, 14), right + Vector2(0, slab_h), bot + Vector2(0, slab_h)]), Color("#5B4F4B"))
	# Executive gold trim along plinth top edge
	draw_polyline(PackedVector2Array([left, bot, right]), Color("#E59F24"), 2.6)
	draw_colored_polygon(PackedVector2Array([top, right, bot, left]), Color(0.45, 0.37, 0.28))

	# Pass 1: M2-C Procedural Terrain (FastNoiseLite elevation, terrace bevels, pebbles/tufts, Nile caustics)
	var grid_col := Color(0.16, 0.14, 0.10, 0.28) if mode != "inspect" else COL_GRID_LINE
	for sum_xy in range(bmin * 2, bmax * 2 + 1):
		for x in range(bmin, bmax + 1):
			var y := sum_xy - x
			if y < bmin or y > bmax:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var pts := _diamond_points(x, y, 0.0)
			var z := str(t["zone"])
			var tier := int(t.get("land_tier", 0))
			var owned := str(t["owner"]) == "player"
			var elev := get_tile_elevation(x, y)
			var dn := _detail_noise.get_noise_2d(float(x), float(y)) if _detail_noise != null else 0.0
			var h_var := (elev - 0.5) * 0.09 + dn * 0.025
			var col := COL_B
			if z == "A": col = COL_A_OWN if owned else (COL_A_PLUS if tier == 4 else COL_A)
			elif z == "B": col = COL_B_OWN if owned else COL_B
			elif z == "C": col = COL_C_OWN if owned else COL_C
			elif z == "R": col = COL_ROAD
			elif z == "W": col = COL_WATER
			elif z == "G": col = COL_PARK
			elif z == "K": col = COL_RIVAL
			elif z == "S": col = COL_SITE_PAD
			elif z == "H": col = COL_A_OWN
			elif z == "P": col = COL_B_OWN
			if z in ["A", "B", "C", "G", "S"]:
				# Warm sandstone contour highlight on higher plots, subtle lush tint near Nile/park
				var near_water := (x <= 3 and y <= 4)
				var g_boost := 0.028 if near_water else 0.0
				col = Color(
					clampf(col.r + h_var, 0.0, 1.0),
					clampf(col.g + h_var * 0.92 + g_boost, 0.0, 1.0),
					clampf(col.b + h_var * 0.72, 0.0, 1.0),
					1.0
				)
			draw_colored_polygon(pts, col)

			# Subtle 2.5D terrain terrace bevel edges on elevated land tiles (tactile organic relief)
			if z in ["A", "B", "C", "G", "S"] and elev > 0.42:
				var bevel_h := clampf(1.5 + (elev - 0.42) * 5.2, 1.5, 4.5)
				draw_line(pts[3], pts[2], Color(col.r * 0.86, col.g * 0.82, col.b * 0.74, 0.65), bevel_h)
				draw_line(pts[2], pts[1], Color(col.r * 0.64, col.g * 0.60, col.b * 0.56, 0.60), bevel_h)

			if z != "R" and z != "W":
				draw_polyline(pts + PackedVector2Array([pts[0]]), grid_col, 1.0)

			var tc_c := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)
			# Deterministic pebbles, desert ridges & grass tufts on empty unowned plots
			if z in ["A", "B", "C"] and str(t["building"]) == "" and not owned:
				if dn > -0.15:
					var tuft_col := Color(0.40, 0.56, 0.30, 0.42) if (x <= 4 and y <= 5) else Color(0.54, 0.50, 0.36, 0.34)
					var ox := sin(float(x * 13 + y * 29)) * 16.0
					var oy := cos(float(x * 7 + y * 17)) * 7.0
					draw_circle(tc_c + Vector2(ox, oy), 2.8, tuft_col)
					draw_circle(tc_c + Vector2(ox + 6.0, oy + 2.0), 2.0, tuft_col)
					draw_circle(tc_c + Vector2(-ox * 0.7, -oy * 0.6), 2.2, Color(0.68, 0.59, 0.46, 0.38))
				if elev > 0.62:
					draw_line(tc_c + Vector2(-18, -3), tc_c + Vector2(12, 4), Color(0.96, 0.89, 0.74, 0.25), 1.4)

			if z == "R":
				var r_n := str(core.get_tile(x, y - 1).get("zone", "")) == "R"
				var r_s := str(core.get_tile(x, y + 1).get("zone", "")) == "R"
				var r_w := str(core.get_tile(x - 1, y).get("zone", "")) == "R"
				var r_e := str(core.get_tile(x + 1, y).get("zone", "")) == "R"
				# Sunlit golden limestone sidewalks on non-road edges
				if not r_n: draw_line(pts[0], pts[1], Color("#E6D8BE"), 4.2)
				if not r_e: draw_line(pts[1], pts[2], Color("#CEBEA4"), 4.2)
				if not r_s: draw_line(pts[2], pts[3], Color("#C4B396"), 4.2)
				if not r_w: draw_line(pts[3], pts[0], Color("#ECE0C9"), 4.2)
				if (r_e or r_w) and not (r_n and r_s):
					var p0 := tile_to_iso(float(x) + 0.15, float(y) + 0.5)
					var p1 := tile_to_iso(float(x) + 0.42, float(y) + 0.5)
					var p2 := tile_to_iso(float(x) + 0.58, float(y) + 0.5)
					var p3 := tile_to_iso(float(x) + 0.85, float(y) + 0.5)
					draw_line(p0, p1, COL_ROAD_DASH, 2.2)
					draw_line(p2, p3, COL_ROAD_DASH, 2.2)
				elif (r_n or r_s) and not (r_e and r_w):
					var p0 := tile_to_iso(float(x) + 0.5, float(y) + 0.15)
					var p1 := tile_to_iso(float(x) + 0.5, float(y) + 0.42)
					var p2 := tile_to_iso(float(x) + 0.5, float(y) + 0.58)
					var p3 := tile_to_iso(float(x) + 0.5, float(y) + 0.85)
					draw_line(p0, p1, COL_ROAD_DASH, 2.2)
					draw_line(p2, p3, COL_ROAD_DASH, 2.2)
				else:
					draw_circle(tc_c, 3.2, Color(0.98, 0.90, 0.72, 0.62))
			elif z == "W":
				# Shallow turquoise shoreline rim + deep Nile current + golden sun-shimmer caustics
				draw_colored_polygon(_diamond_points(x, y, 2.0), Color(0.20, 0.64, 0.76, 0.42))
				draw_colored_polygon(_diamond_points(x, y, 10.0), Color(0.08, 0.35, 0.54, 0.52))
				var wave_off := sin(_anim_t * 1.9 + float(x * 1.3 + y) * 0.9) * 6.5
				var glint_off := cos(_anim_t * 2.5 + float(x * 0.7 - y) * 1.1) * 5.0
				draw_line(tc_c + Vector2(-26 + wave_off, -8), tc_c + Vector2(6 + wave_off, -8), Color(0.84, 0.96, 1.0, 0.46), 2.0, true)
				draw_line(tc_c + Vector2(-10 - wave_off, 8), tc_c + Vector2(22 - wave_off, 8), Color(1.0, 0.90, 0.64, 0.42 * golden_hour_intensity), 2.0, true)
				draw_line(tc_c + Vector2(-16 + glint_off, 1), tc_c + Vector2(-2 + glint_off, 1), Color(1.0, 0.95, 0.78, 0.36 * golden_hour_intensity), 1.5, true)
				if str(core.get_tile(x + 1, y).get("zone", "")) != "W":
					draw_line(pts[1], pts[2], Color("#ECDDC1"), 4.5)
				if str(core.get_tile(x, y + 1).get("zone", "")) != "W":
					draw_line(pts[2], pts[3], Color("#E3D2B2"), 4.5)

			# Color-coded Land Affordability Overlay in `buy_land` mode
			if mode == "buy_land" and tier >= 1 and not owned:
				var lp := core.get_land_price(x, y)
				var price := int(lp.get("price", 0))
				var is_locked := bool(lp.get("locked", false))
				var fill_c := Color(0.39, 0.45, 0.55, 0.22)
				var edge_c := Color("#64748B")
				if not is_locked:
					var ratio := float(price) / maxf(1.0, float(core.company_cash))
					if ratio < 0.50:
						fill_c = Color(0.08, 0.50, 0.24, 0.26)
						edge_c = Color("#15803D")
					elif ratio <= 1.0:
						fill_c = Color(0.71, 0.33, 0.04, 0.26)
						edge_c = Color("#B45309")
					else:
						fill_c = Color(0.73, 0.11, 0.11, 0.22)
						edge_c = Color("#B91C1C")
				var ipts := _diamond_points(x, y, 2.5)
				draw_colored_polygon(ipts, fill_c)
				draw_polyline(ipts + PackedVector2Array([ipts[0]]), edge_c, 2.6)

			if Vector2i(x, y) == selected_tile:
				var spts := _diamond_points(x, y, 2.0)
				draw_polyline(spts + PackedVector2Array([spts[0]]), Color("#0F766E"), 3.8)

	# Pass 2: Adjacency connector lines
	var focus := ghost_tile if (mode == "build" and ghost_tile.x >= 0) else selected_tile
	if focus.x >= 0 and focus.y >= 0:
		var ft := core.get_tile(focus.x, focus.y)
		var bid := ghost_building_id if (mode == "build" and ghost_building_id != "") else str(ft.get("building", ""))
		var lv := 1 if mode == "build" else maxi(1, int(ft.get("level", 1)))
		if bid != "":
			var adj := core.preview_adjacency(bid, lv, focus.x, focus.y)
			var p_from := tile_to_iso(float(focus.x), float(focus.y)) + Vector2(0, HALF_H)
			for note in adj:
				var p_to := tile_to_iso(float(note["tx"]), float(note["ty"])) + Vector2(0, HALF_H)
				if p_from.distance_to(p_to) > 4.0:
					var lcol := Color(0.08, 0.50, 0.24, 0.90) if note["good"] else Color(0.73, 0.11, 0.11, 0.90)
					draw_line(p_from, p_to, lcol, 4.0, true)
					draw_circle(p_to, 7.0, lcol)

	# Pass 3: Y-sorted buildings, active sites, trees, empty plots & tender pins with Golden Hour Shadows
	for sum_xy in range(bmin * 2, bmax * 2 + 1):
		for x in range(bmin, bmax + 1):
			var y := sum_xy - x
			if y < bmin or y > bmax:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var z := str(t["zone"])
			var b_id := str(t["building"])
			var owner_s := str(t["owner"])
			var owned := (owner_s == "player")
			var is_sold := (owner_s == "sold")
			var center := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)
			var active_s := _get_active_site_at(x, y)

			if z == "G":
				_draw_golden_shadow(center + Vector2(0, 4), 28.0, 12.0, 0.22)
				if textures.has("palm_grove"):
					draw_texture_rect(textures["palm_grove"], Rect2(center.x - 62.0, center.y - 68.0, 124.0, 108.0), false, COL_SUN_TINT)
				else:
					draw_circle(center + Vector2(-13, -10), 13.0, Color("#2F6B3B"))
					draw_circle(center + Vector2(12, -7), 10.5, Color("#3A7844"))
			elif not active_s.is_empty():
				var is_mega := str(active_s["tier"]) == "mega"
				var tex_key := "mega_site" if (is_mega and textures.has("mega_site")) else "site"
				if textures.has(tex_key):
					var sz := 132.0 if is_mega else 118.0
					_draw_golden_shadow(center + Vector2(0, 4), sz * 0.40, sz * 0.17, 0.26)
					var rect := Rect2(center.x - sz * 0.5, center.y - sz * 0.78, sz, sz)
					draw_texture_rect(textures[tex_key], rect, false, COL_SUN_TINT)
					var pct := clampf(float(active_s["progress"]) / 100.0, 0.0, 1.0)
					var bp := Vector2(center.x - 32, center.y - sz * 0.78 - 6)
					draw_rect(Rect2(bp, Vector2(64, 9)), Color(0.06, 0.09, 0.16, 0.94), true)
					draw_rect(Rect2(bp + Vector2(1, 1), Vector2(62.0 * pct, 7)), Color("#22D3EE"), true)
					var ph := core.get_site_phase(active_s)
					var ph_txt := ("حفر" if ph == "equipment" else ("أساسات" if ph == "structure" else ("كاميرات" if ph == "elv_systems" else "تشطيب"))) if is_rtl_ui else ("EXC" if ph == "equipment" else ("STR" if ph == "structure" else ("ELV" if ph == "elv_systems" else "FIN")))
					var ph_col := Color("#D97706") if ph == "equipment" else (Color("#0F766E") if ph == "structure" else (Color("#0284C7") if ph == "elv_systems" else Color("#7C3AED")))
					var pp := Vector2(center.x - 26, center.y - sz * 0.78 - 25)
					draw_rect(Rect2(pp, Vector2(52, 17)), ph_col, true)
					draw_string(font, pp + Vector2(0, 13), ph_txt, HORIZONTAL_ALIGNMENT_CENTER, 52.0, 11, Color.WHITE)
					var pulse := 0.55 + 0.45 * sin(_anim_t * 4.5)
					draw_circle(pp + Vector2(58, 8), 5.0, Color(0.98, 0.75, 0.14, pulse))
			elif b_id != "":
				var tex_k := b_id
				var lv := maxi(1, int(t["level"]))
				if b_id == "hq":
					if lv == 1 and textures.has("hq_lv1"):
						tex_k = "hq_lv1"
					elif lv >= 3 and textures.has("hq_lv3"):
						tex_k = "hq_lv3"
					else:
						tex_k = "hq"
				elif b_id == "res_building":
					tex_k = "res_building" if textures.has("res_building") else ("landmark_done" if textures.has("landmark_done") else "apartment")
				elif b_id == "comm_tower":
					tex_k = "comm_tower" if textures.has("comm_tower") else ("hq_lv3" if textures.has("hq_lv3") else "landmark_done")
				if textures.has(tex_k):
					var scale_sz := 114.0 + float(lv - 1) * 14.0
					if tex_k == "hq_lv3":
						scale_sz = 152.0 if b_id == "hq" else 138.0
					elif tex_k == "comm_tower":
						scale_sz = 136.0 + float(lv - 1) * 12.0
					elif tex_k == "res_building":
						scale_sz = 122.0 + float(lv - 1) * 12.0
					_draw_golden_shadow(center + Vector2(0, 4), scale_sz * 0.40, scale_sz * 0.17, 0.28)
					var rect := Rect2(center.x - scale_sz * 0.5, center.y - scale_sz * 0.78, scale_sz, scale_sz)
					var under_build := int(t.get("build_turns_left", 0)) > 0 and not is_sold
					var tint := Color(1.03, 0.99, 0.92, 0.92) if under_build else COL_SUN_TINT
					draw_texture_rect(textures[tex_k], rect, false, tint)
					if is_sold:
						var s_pos := Vector2(center.x - 28, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(s_pos, Vector2(56, 18)), Color("#15803D"), true)
						draw_string(font, s_pos + Vector2(0, 13), "مباع" if is_rtl_ui else "Sold", HORIZONTAL_ALIGNMENT_CENTER, 56.0, 10, Color.WHITE)
					elif under_build:
						var sc_r := Rect2(center.x - 36, center.y - 42, 72, 46)
						draw_rect(sc_r, Color("#F59E0B"), false, 2.2)
						draw_line(sc_r.position, sc_r.position + sc_r.size, Color(0.96, 0.62, 0.04, 0.55), 1.4)
						var b_pos := Vector2(center.x - 34, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(b_pos, Vector2(68, 18)), Color("#B45309"), true)
						draw_string(font, b_pos + Vector2(0, 13), "قيد الإنشاء" if is_rtl_ui else "Building", HORIZONTAL_ALIGNMENT_CENTER, 68.0, 10, Color.WHITE)
					else:
						var pill_pos := Vector2(center.x - 16, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(pill_pos, Vector2(32, 18)), Color(0.08, 0.13, 0.24, 0.92), true)
						draw_string(font, pill_pos + Vector2(0, 14), "L" + str(lv), HORIZONTAL_ALIGNMENT_CENTER, 32.0, 12, Color("#FEF3C7"))
			elif owned and b_id == "" and textures.has("empty_plot"):
				draw_texture_rect(textures["empty_plot"], Rect2(center.x - 54.0, center.y - 68.0, 108.0, 108.0), false, COL_SUN_TINT)
			elif z == "S":
				var sid_t := str(t.get("site_id", "S"))
				if core.completed_landmarks.has(sid_t) and textures.has("landmark_done"):
					_draw_golden_shadow(center + Vector2(0, 4), 52.0, 22.0, 0.28)
					draw_texture_rect(textures["landmark_done"], Rect2(center.x - 64.0, center.y - 78.0, 128.0, 108.0), false, COL_SUN_TINT)
					var done_cnt := int(core.completed_landmarks[sid_t].get("count", 1))
					var l_pos := Vector2(center.x - 22, center.y - 82)
					draw_rect(Rect2(l_pos, Vector2(44, 16)), Color("#15803D"), true)
					draw_string(font, l_pos + Vector2(0, 12), sid_t + " ×" + str(done_cnt), HORIZONTAL_ALIGNMENT_CENTER, 44.0, 10, Color.WHITE)
				else:
					var pend := _is_pending_bid_at(x, y)
					var pin_col := Color("#B45309") if pend else Color("#0F766E")
					draw_circle(center + Vector2(4, 5), 14.0, Color(0.14, 0.11, 0.19, 0.36))
					draw_circle(center, 15.0, Color(0.08, 0.13, 0.24, 0.90))
					draw_circle(center, 12.0, pin_col)
					draw_string(font, center + Vector2(-18, 5), sid_t, HORIZONTAL_ALIGNMENT_CENTER, 36.0, 12, Color.WHITE)
			elif z == "K":
				if textures.has("rival_tower"):
					_draw_golden_shadow(center + Vector2(0, 4), 46.0, 20.0, 0.26)
					draw_texture_rect(textures["rival_tower"], Rect2(center.x - 58.0, center.y - 72.0, 116.0, 102.0), false, COL_SUN_TINT)
				else:
					draw_rect(Rect2(center + Vector2(-18, -22), Vector2(36, 26)), Color(0.45, 0.30, 0.28, 0.92), true)

			if mode == "buy_land" and int(t.get("land_tier", 0)) >= 1 and not owned and (cur_zoom >= 0.44 or Vector2i(x, y) == selected_tile):
				var lp := core.get_land_price(x, y)
				var price := int(lp.get("price", 0))
				var is_locked := bool(lp.get("locked", false))
				var badge_bg := Color("#475569")
				if not is_locked:
					var ratio := float(price) / maxf(1.0, float(core.company_cash))
					badge_bg = Color("#15803D") if ratio < 0.50 else (Color("#B45309") if ratio <= 1.0 else Color("#B91C1C"))
				var ptxt := EconomyCore.fmt_money(price) if not is_locked else "T4"
				draw_rect(Rect2(center + Vector2(-24, -9), Vector2(48, 18)), badge_bg, true)
				draw_string(font, center + Vector2(-24, 5), ptxt, HORIZONTAL_ALIGNMENT_CENTER, 48.0, 11, Color.WHITE)

	# Pass 3b: Living city traffic + Nile Felucca + Supply Truck + Executive CEO SUV
	var p_row_l := tile_to_iso(float(bmin) + 0.3, 5.5)
	var p_row_r := tile_to_iso(float(bmax) + 0.7, 5.5)
	var p_col_t := tile_to_iso(5.5, float(bmin) + 0.3)
	var p_col_b := tile_to_iso(5.5, float(bmax) + 0.7)
	var car_specs := [
		[p_row_l, p_row_r, fmod(_anim_t * 0.08, 1.0), Color("#E11D48")],
		[p_row_r, p_row_l, fmod(_anim_t * 0.07 + 0.45, 1.0), Color("#0EA5E9")],
		[p_col_t, p_col_b, fmod(_anim_t * 0.075 + 0.2, 1.0), Color("#F8FAFC")],
		[p_col_b, p_col_t, fmod(_anim_t * 0.065 + 0.7, 1.0), Color("#10B981")]
	]
	for cs in car_specs:
		var cp: Vector2 = cs[0].lerp(cs[1], float(cs[2]))
		draw_circle(cp + Vector2(2, 3), 4.2, Color(0.14, 0.11, 0.19, 0.28))
		draw_rect(Rect2(cp + Vector2(-5, -3), Vector2(10, 6)), cs[3], true)
		draw_rect(Rect2(cp + Vector2(-5, -3), Vector2(10, 6)), Color("#0F172A"), false, 1.0)

	# Executive CEO SUV (Chase Camera target!)
	var ceo_p := tile_to_iso(_ceo_tile_pos.x, _ceo_tile_pos.y) + Vector2(0, HALF_H)
	if chase_camera_enabled:
		var h_pulse := 0.40 + 0.28 * sin(_anim_t * 4.2)
		draw_circle(ceo_p, 18.0, Color(0.96, 0.62, 0.04, h_pulse * 0.35))
		draw_arc(ceo_p, 18.0, 0.0, TAU, 24, Color(0.96, 0.62, 0.04, h_pulse), 2.2)
	draw_circle(ceo_p + Vector2(3, 4), 7.5, Color(0.14, 0.11, 0.19, 0.32))
	draw_rect(Rect2(ceo_p + Vector2(-9, -6), Vector2(18, 10)), Color("#0F172A"), true)
	draw_rect(Rect2(ceo_p + Vector2(-5, -5), Vector2(10, 5)), Color("#F59E0B"), true)
	draw_rect(Rect2(ceo_p + Vector2(-9, -6), Vector2(18, 10)), Color("#FDE68A"), false, 1.2)
	var dir_v := (_ceo_goal_tile - _ceo_tile_pos)
	if dir_v.length() > 0.05:
		var iso_dir := tile_to_iso(dir_v.x, dir_v.y).normalized()
		draw_colored_polygon(PackedVector2Array([
			ceo_p + iso_dir * 8.0,
			ceo_p + iso_dir * 26.0 + iso_dir.orthogonal() * 6.0,
			ceo_p + iso_dir * 26.0 - iso_dir.orthogonal() * 6.0
		]), Color(1.0, 0.96, 0.76, 0.26))

	# Tiny white-sailed Nile felucca gliding gently across the river when waterfront is unlocked (Era 2+)
	if bmin <= 1:
		var f_u := 0.5 + 0.45 * sin(_anim_t * 0.24)
		var f_pos := tile_to_iso(maxf(float(bmin) + 0.2, 0.5) + f_u * (1.2 if bmin == 1 else 1.9), maxf(float(bmin) + 0.2, 1.0) + sin(_anim_t * 0.5) * 0.15)
		draw_colored_polygon(PackedVector2Array([f_pos + Vector2(-10, 0), f_pos + Vector2(10, 0), f_pos + Vector2(6, 5), f_pos + Vector2(-6, 5)]), Color("#6B4423"))
		draw_colored_polygon(PackedVector2Array([f_pos + Vector2(0, -1), f_pos + Vector2(1, -18), f_pos + Vector2(10, -2)]), Color("#FFFDF7"))

	var wh_pos := Vector2(-9999, -9999)
	for t in core.tiles:
		if str(t["owner"]) == "player" and str(t["building"]) == "warehouse" and int(t.get("build_turns_left", 0)) == 0:
			wh_pos = tile_to_iso(float(t["x"]), float(t["y"])) + Vector2(0, HALF_H)
			break
	if wh_pos.x > -5000.0 and not core.sites.is_empty():
		var st0: Dictionary = core.sites[0]
		var dst := tile_to_iso(float(st0["x"]), float(st0["y"])) + Vector2(0, HALF_H)
		var u := fmod(_anim_t * 0.28, 1.0)
		var t_pos := wh_pos.lerp(dst, (u * 2.0) if u < 0.5 else ((1.0 - u) * 2.0))
		draw_circle(t_pos + Vector2(2, 4), 6.0, Color(0.14, 0.11, 0.19, 0.28))
		draw_rect(Rect2(t_pos + Vector2(-7, -5), Vector2(14, 9)), Color("#F59E0B"), true)
		draw_rect(Rect2(t_pos + Vector2(-7, -5), Vector2(14, 9)), Color("#0F172A"), false, 1.5)

	# Pass 3c: Soft diagonal golden-hour volumetric sunbeams (subtle, never obscuring readability)
	var ray_a := 0.068 * golden_hour_intensity
	for i in range(3):
		var rx := -520.0 + float(i) * 340.0 + sin(_anim_t * 0.3 + float(i)) * 18.0
		draw_colored_polygon(PackedVector2Array([
			Vector2(rx - 140.0, -480.0),
			Vector2(rx + 60.0, -480.0),
			Vector2(rx + 560.0, 920.0),
			Vector2(rx + 320.0, 920.0)
		]), Color(1.0, 0.88, 0.56, ray_a))

	# Build placement golden pulse ring FX
	if _build_fx_timer > 0.0 and _build_fx_tile.x >= 0:
		var f_pts := _diamond_points(_build_fx_tile.x, _build_fx_tile.y, -4.0 * (1.4 - _build_fx_timer))
		var alpha_f := clampf(_build_fx_timer / 1.4, 0.0, 1.0)
		draw_polyline(f_pts + PackedVector2Array([f_pts[0]]), Color(0.98, 0.75, 0.14, alpha_f), 4.5)

	# Golden pulsing badges for Claimable IPCs ready on the map!
	if core != null:
		var bob := sin(_anim_t * 5.0) * 4.0
		for ci in core.claimable_ipcs:
			var cp_i := tile_to_iso(float(ci.get("x", 6)), float(ci.get("y", 6))) + Vector2(0, -56.0 + bob)
			var c_lbl := ("مستخلص +" if is_rtl_ui else "Claim +") + EconomyCore.fmt_money(int(ci.get("amount", 0)))
			var box_r := Rect2(cp_i + Vector2(-46, -13), Vector2(92, 24))
			draw_rect(box_r, Color("#F59E0B"), true)
			draw_rect(box_r, Color("#0F172A"), false, 2.0)
			draw_string(font, box_r.position + Vector2(0, 16), c_lbl, HORIZONTAL_ALIGNMENT_CENTER, 92.0, 11, Color("#0F172A"))

	# Rising floating number FX (+cash / build feedback)
	for fx in _float_fx:
		var prog := 1.0 - clampf(float(fx["timer"]) / maxf(0.1, float(fx["dur"])), 0.0, 1.0)
		var fp: Vector2 = fx["pos"] + Vector2(0, -52.0 * prog)
		var fc: Color = fx["col"]
		fc.a = clampf(1.0 - prog * prog, 0.0, 1.0)
		draw_string(font, fp + Vector2(-50, 1), str(fx["text"]), HORIZONTAL_ALIGNMENT_CENTER, 100.0, 15, Color(0, 0, 0, fc.a * 0.55))
		draw_string(font, fp + Vector2(-50, 0), str(fx["text"]), HORIZONTAL_ALIGNMENT_CENTER, 100.0, 15, fc)

	# Pass 4: GhostPreview on Build mode
	if mode == "build" and ghost_building_id != "" and ghost_tile.x >= 0 and ghost_tile.y >= 0:
		var chk := core.can_place_building(ghost_building_id, ghost_tile.x, ghost_tile.y)
		var g_pts := _diamond_points(ghost_tile.x, ghost_tile.y, 1.0)
		var ok := bool(chk["ok"])
		draw_colored_polygon(g_pts, Color(0.08, 0.50, 0.24, 0.42) if ok else Color(0.73, 0.11, 0.11, 0.45))
		draw_polyline(g_pts + PackedVector2Array([g_pts[0]]), Color("#15803D") if ok else Color("#B91C1C"), 3.2)
		var tex_k := "hq_lv1" if (ghost_building_id == "hq" and textures.has("hq_lv1")) else ("res_building" if (ghost_building_id == "res_building" and textures.has("res_building")) else ("comm_tower" if (ghost_building_id == "comm_tower" and textures.has("comm_tower")) else ghost_building_id))
		if textures.has(tex_k):
			var gc := tile_to_iso(float(ghost_tile.x), float(ghost_tile.y)) + Vector2(0, HALF_H)
			draw_texture_rect(textures[tex_k], Rect2(gc.x - 56, gc.y - 88, 112, 112), false, Color(0.55, 1.0, 0.65, 0.80) if ok else Color(1.0, 0.45, 0.45, 0.72))
