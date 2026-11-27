extends SceneTree

var sprite: AnimatedSprite2D
var observed: Array = []
var started: int
var failed = false

func _initialize():
	var resource = load("res://sprites/forest_spirit.tres") as SpriteFrames
	check(resource != null, "SpriteFrames resource loads")
	check(resource.has_animation("idle"), "idle animation name")
	check(resource.get_animation_loop("idle"), "loop setting")
	check(resource.get_frame_count("idle") == 5, "frame count including independent copy")
	check(is_equal_approx(resource.get_animation_speed("idle"), 10.0), "10 FPS reference clock")
	var durations = [1.25, 1.25, 1.0, 1.5, 1.0]
	for i in range(5):
		check(is_equal_approx(resource.get_frame_duration("idle", i), durations[i]), "relative duration " + str(i))
		var texture = resource.get_frame_texture("idle", i) as AtlasTexture
		check(texture != null and texture.region.size == Vector2(32, 32), "atlas size " + str(i))
		check(texture.region.position == Vector2((i % 4) * 32, floor(i / 4.0) * 32), "atlas position " + str(i))
	var packed = load("res://sprites/forest_spirit.tscn") as PackedScene
	check(packed != null, "scene loads")
	sprite = packed.instantiate() as AnimatedSprite2D
	check(sprite != null and sprite.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST, "AnimatedSprite2D nearest filtering")
	root.add_child.call_deferred(sprite)
	await process_frame
	await process_frame
	sprite.stop()
	sprite.frame = 0
	sprite.frame_progress = 0.0
	started = Time.get_ticks_msec()
	sprite.frame_changed.connect(record_frame)
	sprite.animation_looped.connect(finish)
	sprite.play("idle")
	print("GODOT_RESOURCE_CHECKS_PASS")

func record_frame():
	observed.append({"frame": sprite.frame, "elapsed": Time.get_ticks_msec() - started})

func finish():
	var elapsed = Time.get_ticks_msec() - started
	check(abs(elapsed - 600) <= 35, "actual animation elapsed " + str(elapsed))
	check(observed.size() >= 4, "actual frame progression")
	if failed:
		quit(1)
	else:
		print("GODOT_ANIMATION_PASS elapsed_ms=", elapsed, " transitions=", observed)
		quit(0)

func check(ok: bool, label: String):
	if not ok:
		printerr("GODOT_CHECK_FAILED: ", label)
		failed = true
		quit(1)
