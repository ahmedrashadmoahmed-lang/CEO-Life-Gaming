extends SceneTree
## Windowed Visual Screenshot Capture Suite for CEO Empire (G1 SimCity Godot 4).
## Captures real rendered viewport PNGs inside test-results/godot-g1/:
##   1. start-390x844.png         (warm sunlit start overlay)
##   2. city-390x844.png          (Cairo 12x12 isometric grid + TopHUD + BuildDock)
##   3. build-preview-390x844.png (BuildPalette + green GhostPreview + adjacency glow lines)
##   4. weekly-report-390x844.png (WeeklyReport <=3 causal lines + MBA chip)
##   5. theory-card-390x844.png   (4-part TheoryCardDialog)
##   6. city-1366x768.png         (desktop wide overview)

var OUT_DIR: String = ""


func _init() -> void:
	OUT_DIR = ProjectSettings.globalize_path("res://").path_join("../test-results/godot-g1").simplify_path()
	DirAccess.make_dir_recursive_absolute(OUT_DIR)
	call_deferred("_run_captures")


func _wait_frames(n: int = 8) -> void:
	for i in range(n):
		await process_frame


func _save_shot(shot_name: String) -> void:
	await _wait_frames(10)
	var img: Image = root.get_texture().get_image()
	var path: String = OUT_DIR + "/" + shot_name
	var err := img.save_png(path)
	print("SHOT " + shot_name + " size=" + str(img.get_width()) + "x" + str(img.get_height()) + " err=" + str(err))


func _run_captures() -> void:
	var scene := load("res://scenes/Main.tscn") as PackedScene
	var game := scene.instantiate()
	root.add_child(game)

	# 1. Mobile 390x844 start overlay
	DisplayServer.window_set_size(Vector2i(390, 844))
	root.content_scale_size = Vector2i(390, 844)
	await _wait_frames(12)
	print("FONT_LOADED=" + str(game.custom_font != null))
	await _save_shot("start-390x844.png")

	# 2. Mobile 390x844 live city (buy valid plots (8,6) Zone C next to S0 & (6,7) Zone B next to HQ!)
	if game.start_overlay:
		game.start_overlay.visible = false
	game.core.new_game(424242)
	game.world.setup(game.core)
	game.core.buy_land(8, 6)
	game.core.build_on_tile("warehouse", 8, 6)
	game.core.buy_land(6, 7)
	game.world.center_on_tile(6, 6, 0.56)
	game.world.queue_redraw()
	game._refresh_hud()
	await _save_shot("city-390x844.png")

	# 3. Mobile 390x844 BuildPalette + GREEN GhostPreview + Adjacency lines on owned (6,7)
	game._open_build_palette()
	game.active_build_id = "sales_office"
	game.pending_build_tile = Vector2i(6, 7)
	game.world.mode = "build"
	game.world.ghost_building_id = "sales_office"
	game.world.ghost_tile = Vector2i(6, 7)
	game.world.selected_tile = Vector2i(6, 7)
	game._refresh_build_palette_bar()
	game.world.queue_redraw()
	await _save_shot("build-preview-390x844.png")

	# 4. Mobile 390x844 WeeklyReport (<=3 causal lines + MBA chip)
	game._hide_sheets()
	var res: Dictionary = game.core.end_week()
	game._refresh_hud()
	game.world.queue_redraw()
	game._open_weekly_report(res)
	await _save_shot("weekly-report-390x844.png")

	# 5. Mobile 390x844 4-part TheoryCardDialog
	game._open_theory_modal("wc")
	await _save_shot("theory-card-390x844.png")

	# 6. Desktop 1366x768 overview
	game._hide_modals()
	game._hide_sheets()
	DisplayServer.window_set_size(Vector2i(1366, 768))
	root.content_scale_size = Vector2i(1366, 768)
	game.world.center_on_tile(6, 6, 0.92)
	game.world.queue_redraw()
	await _save_shot("city-1366x768.png")

	print("ALL_SHOTS_DONE=true")
	quit(0)
