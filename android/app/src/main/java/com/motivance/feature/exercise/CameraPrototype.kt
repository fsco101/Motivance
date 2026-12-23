package com.motivance.feature.exercise

import com.motivance.designsystem.displayName
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.selection.toggleable
import android.Manifest
import android.content.pm.PackageManager
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.SystemClock
import android.os.Build
import android.os.PowerManager
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.pointer.pointerInput
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.compose.animation.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import com.motivance.R
import com.motivance.designsystem.*
import com.motivance.assessment.CameraDiagnostics
import com.motivance.assessment.FrameAction
import com.motivance.assessment.PerformancePolicy
import com.motivance.data.local.ExerciseJson
import androidx.compose.ui.semantics.*
import com.motivance.domain.Landmark
import com.motivance.domain.*
import com.motivance.feature.rehabilitation.sideText
import com.motivance.BuildConfig
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.delay

private data class DisplayFrame(val bitmap: Bitmap, val points: List<Landmark>, val latency: Long)

/** Deliberately renders the same upright bitmap used for inference: no independent preview crop. */
/** [lastOfDay] says whether the exercise just finished was the last one due today, read once the session is saved. */
@Composable fun CameraPrototype(ownerId:String="local-demo",lastOfDay:()->Boolean={false},onBack: () -> Unit) {
    val context=LocalContext.current; val lifecycle=LocalLifecycleOwner.current
    val session:ExerciseSessionViewModel=viewModel()
    val exercise by session.state.collectAsStateWithLifecycle()
    var consent by remember { mutableStateOf(false) }
    var exitRequested by remember { mutableStateOf(false) }
    LaunchedEffect(ownerId) { session.configure(ownerId) }
    // A set that ends on its own time goes to the results too, as Finish does, after a moment to celebrate it (#130).
    var celebrating by remember { mutableStateOf(false) }
    LaunchedEffect(exercise.saved) { if(exercise.saved && (exitRequested || exercise.sides.isNotEmpty())) celebrating=true }
    var permission by remember { mutableStateOf(ContextCompat.checkSelfPermission(context,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) }
    val launcher=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { permission=it }
    var front by remember { mutableStateOf(false) }
    var paused by remember { mutableStateOf(false) }
    var display by remember { mutableStateOf<DisplayFrame?>(null) }
    var error by remember { mutableStateOf<Int?>(null) }
    var active by remember { mutableStateOf(lifecycle.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) }
    var diagnostics by remember { mutableStateOf<CameraDiagnostics.Snapshot?>(null) }
    var thermalStatus by remember { mutableStateOf(-1) }
    // Recording is the patient's choice: once agreed, each prescribed session starts recorded and the switch turns it off for one
    // (#175). The camera check and demonstrations are never recorded.
    val videoStore=remember {SessionVideoStore(context)}
    var prompt by remember(ownerId) {mutableStateOf(videoStore.prompt(ownerId))}
    val opened=remember(ownerId) {prompt to System.currentTimeMillis()}
    var answered by remember(ownerId) {mutableStateOf(false)}
    val storageReady=!GalleryVideos.needsStoragePermission || ContextCompat.checkSelfPermission(context,Manifest.permission.WRITE_EXTERNAL_STORAGE)==PackageManager.PERMISSION_GRANTED
    var record by remember(ownerId) {mutableStateOf(prompt.agreed && storageReady)}
    var askingToRecord by remember {mutableStateOf(false)}
    var recordedRun by remember {mutableStateOf(false)}
    val prescribed=!exercise.rules.demo
    LaunchedEffect(prescribed) {if(!prescribed) record=false}
    val appAsking=prescribed && permission && exercise.id==null && !exercise.saved && !answered && RecordPrompts.shouldAsk(opened.first,opened.second)
    fun savePrompt(next:RecordPrompt) {videoStore.savePrompt(ownerId,next); prompt=next}
    val recording=remember {ActiveRecording()}
    val videoCaption by rememberUpdatedState(exercise.rules.displayName())
    val storageLauncher=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {record=it}
    fun turnOnRecording() {
        if(GalleryVideos.needsStoragePermission && ContextCompat.checkSelfPermission(context,Manifest.permission.WRITE_EXTERNAL_STORAGE)!=PackageManager.PERMISSION_GRANTED)
            storageLauncher.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
        else record=true
    }
    fun finishRecording() {
        val recorder=recording.recorder ?: return
        val sessions=recording.sessions.toList()
        recording.recorder=null; recording.sessions.clear(); recording.live=false
        session.videoPending()
        recorder.finish {file -> session.keepVideo(file,sessions)}
    }
    // The recording begins with the session, so a screen that is only opened writes nothing. Each side of a set joins the same video.
    LaunchedEffect(exercise.id,record) {
        val id=exercise.id ?: return@LaunchedEffect
        if(!record) return@LaunchedEffect
        if(recording.recorder==null) {
            recording.recorder=SessionRecorder(java.io.File(context.cacheDir,"session-video/$id.mp4"))
            recording.live=true
            recordedRun=true
        }
        if(id !in recording.sessions) recording.sessions+=id
    }
    LaunchedEffect(exercise.saved) {
        if(!exercise.saved) return@LaunchedEffect
        finishRecording()
        // A prescribed session saved without recording counts toward asking again.
        if(prescribed && !recordedRun) savePrompt(RecordPrompts.unrecorded(videoStore.prompt(ownerId)))
    }
    DisposableEffect(Unit) {onDispose {finishRecording()}}
    DisposableEffect(lifecycle) {
        val observer=LifecycleEventObserver { _, event ->
            active=lifecycle.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
            if(event==Lifecycle.Event.ON_RESUME) permission=ContextCompat.checkSelfPermission(context,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED
            if(!active) { display=null; session.interrupt() }
        }
        lifecycle.lifecycle.addObserver(observer)
        onDispose { lifecycle.lifecycle.removeObserver(observer) }
    }
    if(permission && active && !paused) DisposableEffect(front,lifecycle) {
        val executor=Executors.newSingleThreadExecutor()
        val disposed=AtomicBoolean(false)
        val runtimeFailed=AtomicBoolean(false)
        val awaitingUi=AtomicBoolean(false)
        val main=ContextCompat.getMainExecutor(context)
        val future=ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider?=null
        var analysis: ImageAnalysis?=null
        var detector: PoseLandmarker?=null
        val meter=CameraDiagnostics()
        future.addListener({
            if(!disposed.get()) try {
                provider=future.get()
                val useCase=ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888).build()
                analysis=useCase
                useCase.setAnalyzer(executor) { image ->
                    try {
                        if(!disposed.get() && !runtimeFailed.get() && !awaitingUi.get()) {
                            if(detector==null) detector=PoseLandmarker.createFromOptions(context,PoseLandmarker.PoseLandmarkerOptions.builder().setBaseOptions(BaseOptions.builder().setModelAssetPath("models/pose_landmarker_lite.task").build()).setRunningMode(RunningMode.VIDEO).setNumPoses(2).build())
                            val source=image.toBitmap()
                            val matrix=Matrix().apply { postRotate(image.imageInfo.rotationDegrees.toFloat()) }
                            val upright=Bitmap.createBitmap(source,0,0,source.width,source.height,matrix,true)
                            if(source!==upright) source.recycle()
                            val start=SystemClock.uptimeMillis()
                            // MPImage.close() recycles its bitmap. Keep the displayed bitmap independent.
                            val mpImage=BitmapImageBuilder(upright.copy(Bitmap.Config.ARGB_8888,false)).build()
                            val result=try { detector!!.detectForVideo(mpImage,start) } finally { mpImage.close() }
                            val people=result.landmarks().map { body -> body.map { Landmark(it.x(),it.y(),minOf(it.visibility().orElse(0f),it.presence().orElse(0f))) } }
                            val points=people.firstOrNull().orEmpty()
                            val frame=DisplayFrame(upright,points,SystemClock.uptimeMillis()-start)
                            val snapshot=meter.record(start,frame.latency)
                            awaitingUi.set(true)
                            main.execute {
                                try {
                                    if(!disposed.get() && active && !paused) {
                                        thermalStatus=if(Build.VERSION.SDK_INT>=29) context.getSystemService(PowerManager::class.java).currentThermalStatus else -1
                                        when(PerformancePolicy.frameAction(thermalStatus,SystemClock.uptimeMillis()-start)) {
                                            FrameAction.PAUSE -> {
                                                session.interrupt(); paused=true; display=null; error=R.string.camera_thermal_pause
                                                upright.recycle()
                                            }
                                            // A late frame is skipped, never a reason to stop recording (issue #95).
                                            FrameAction.DROP -> upright.recycle()
                                            FrameAction.PROCESS -> {
                                                display=frame;diagnostics=snapshot;error=null;session.frame(people,upright.width,upright.height,start)
                                                // The shown bitmap is never recycled, so the recorder can draw it on its own thread.
                                                recording.recorder?.let {recorder ->
                                                    val now=session.state.value
                                                    val angle=now.metrics.angleDegrees?.takeIf {now.metrics.quality==TrackingQuality.READY && it.isFinite()}
                                                    recorder.offer(VideoFrame(upright,points,front,now.rules,now.metrics.quality,angle,
                                                        context.getString(R.string.video_caption,videoCaption,angle?.let {"%.0f°".format(it)} ?: "—",now.metrics.completed,now.rules.targetRepetitions)))
                                                }
                                            }
                                        }
                                    } else upright.recycle()
                                } finally {awaitingUi.set(false)}
                            }
                        }
                    } catch(e: LinkageError) {
                        runtimeFailed.set(true)
                        main.execute { if(!disposed.get()) { useCase.clearAnalyzer(); display=null; session.interrupt(); error=R.string.pose_runtime_unavailable } }
                    } catch(e: Exception) { main.execute { if(!disposed.get()) { display=null; session.interrupt(); error=R.string.camera_analysis_failed } } }
                    finally { image.close() }
                }
                provider!!.bindToLifecycle(lifecycle,if(front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA,useCase)
            } catch(e: Exception) { error=R.string.camera_unavailable }
        },main)
        onDispose {
            session.interrupt()
            disposed.set(true); analysis?.clearAnalyzer(); analysis?.let { provider?.unbind(it) }; display=null; diagnostics=null
            executor.execute { detector?.close() }; executor.shutdown()
        }
    }
    // A counted repetition is confirmed by touch as well as by the number, so the patient can keep their eyes on the movement.
    val haptics=rememberHaptics()
    var lastCount by remember {mutableIntStateOf(exercise.metrics.completed)}
    LaunchedEffect(exercise.metrics.completed) {
        if(exercise.metrics.completed>lastCount && exercise.metrics.running) haptics.confirm()
        lastCount=exercise.metrics.completed
    }
    LaunchedEffect(exercise.metrics.feedback) {if(exercise.metrics.feedback==RepFeedback.TARGET_REACHED) haptics.tick()}
    // Spoken feedback after each result while the patient's voice setting is on (issue #96).
    val voiceSetting=remember {RepSoundSetting(context)}
    var voice by remember {mutableStateOf(voiceSetting.enabled)}
    // The voice-over language (#177): the patient's choice, or the app's language until they choose.
    val language=VoiceLanguage.resolve(LocalVoiceLanguage.current,LocalConfiguration.current.locales[0].language)
    val exerciseName=exercise.rules.displayName()
    val spokenName by rememberUpdatedState(exerciseName)
    // One voice for the cues and the finish, so neither talks over the other.
    val voiceOver=remember {VoiceOver(context)}
    DisposableEffect(voiceOver) {onDispose {voiceOver.release()}}
    // The finish tune and its line have their own switch.
    val finishSetting=remember {FinishSoundSetting(context)}
    var finishSound by remember {mutableStateOf(finishSetting.enabled)}
    val finishPlayer=remember(language) {FinishPlayer(context,language,voiceOver)}
    DisposableEffect(finishPlayer) {onDispose {finishPlayer.release()}}
    val latestLastOfDay by rememberUpdatedState(lastOfDay)
    if(voice) {
        val player=remember(language) {RepCuePlayer(context,language,voiceOver)}
        DisposableEffect(player) {onDispose {player.release()}}
        LaunchedEffect(player) {session.results.collect {player.play(it)}}
        // With the finish sound on, the celebration says the set is over instead.
        LaunchedEffect(player) {session.cues.collect {if(!(it==SetCue.Complete && finishSound)) player.announce(it,spokenName,session::announced)}}
        // Positioning guidance, once a problem has lasted a moment (#177); the screen already shows it in words.
        val gate=remember(player) {GuidanceGate()}
        LaunchedEffect(player,exercise.metrics.quality) {
            val quality=exercise.metrics.quality
            gate.update(quality,SystemClock.elapsedRealtime())?.let(player::guide)
            delay(1600)
            gate.update(quality,SystemClock.elapsedRealtime())?.let(player::guide)
        }
    } else {
        // Nothing to wait for: the countdown to the next side starts straight away.
        LaunchedEffect(exercise.switching?.stage) {if(exercise.switching?.stage==SwitchStage.ANNOUNCING) session.announced()}
    }
    if(celebrating) {
        // Both sides of a set count together; a single side is one entry.
        val sides=exercise.sides
        val completed=if(sides.isEmpty()) exercise.metrics.completed else sides.sumOf {it.metrics.completed}
        val target=if(sides.isEmpty()) exercise.rules.targetRepetitions else sides.sumOf {it.target}
        val rom=if(sides.isEmpty()) exercise.metrics.romDegrees else sides.mapNotNull {it.metrics.romDegrees}.maxOrNull()
        var left by remember {mutableStateOf(false)}
        val leave={if(!left) {left=true; onBack()}}
        var dayDone by remember {mutableStateOf(false)}
        val still=rememberReducedMotion()
        LaunchedEffect(Unit) {
            if(finishSound) finishPlayer.chime()
            // A moment for the saved session to reach today's list before asking whether it was the last.
            delay(600)
            dayDone=!exercise.rules.demo && latestLastOfDay()
            if(finishSound) finishPlayer.say(completed,target,dayDone)
            delay(2900)
            leave()
        }
        DarkStage()
        SessionTheme {FinishCelebration(completed,target,rom,dayDone,still,leave)}
        return
    }
    DarkStage()
    // The camera fills the screen. Everything that is not watched while moving lives in a floating panel the patient opens.
    var controlsOpen by rememberSaveable {mutableStateOf(false)}
    // Starting or resuming gives the screen back to the camera; a finished set brings the panel back for what comes next.
    LaunchedEffect(exercise.metrics.running) {if(exercise.metrics.running) controlsOpen=false}
    LaunchedEffect(exercise.saved) {if(exercise.saved) controlsOpen=true}
    BackHandler(controlsOpen) {controlsOpen=false}
    val switching=exercise.switching
    val shown=display
    SessionTheme {
    Box(Modifier.fillMaxSize().background(Motion.Night)) {
        // The coach replaces a result banner that the engine cleared on the very next frame (issue #95).
        SkeletonPreview(shown?.bitmap,shown?.points.orEmpty(),front,exercise.rules,exercise.metrics,stringResource(exercise.metrics.quality.label()),
            Modifier.fillMaxSize(),details=false,coach={RepCoach(exercise,paused)},fullScreen=true,
            header={
                Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                        Image(painterResource(R.drawable.motivance_logo),null,Modifier.size(28.dp))
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.camera_title),style=MaterialTheme.typography.labelMedium,color=Motion.NightInk)
                            Text(exerciseName,style=MaterialTheme.typography.titleMedium,color=Color.White,modifier=Modifier.semantics {heading()})
                        }
                        StatusPill(stringResource(if(exercise.rules.demo) R.string.calc_source_demo_short else R.string.calc_source_prescribed_short),
                            if(exercise.rules.demo) PillTone.NEUTRAL else PillTone.POSITIVE)
                    }
                    if(recording.live) StatusPill(stringResource(R.string.video_recording),PillTone.ATTENTION)
                    error?.let {FeedbackNotice(it,error=true)}
                }
            },
            footer={
                if(!permission) Surface(shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.surface) {
                    Column(Modifier.fillMaxWidth().padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
                        Text(stringResource(R.string.camera_privacy),style=MaterialTheme.typography.bodyMedium,color=Motion.NightInk)
                        Button({launcher.launch(Manifest.permission.CAMERA)},Modifier.fillMaxWidth().heightIn(min=52.dp)) {Text(stringResource(R.string.allow_camera))}
                        TextButton({context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:${context.packageName}")))},Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.open_app_settings))}
                    }
                }
                // Between sides the countdown and its choices stay on the camera, where the patient is looking.
                if(switching!=null) SideSwitchCard(switching,{haptics.tick();session.pauseSwitch()},{haptics.confirm();session.startNextSide()})
                if(!controlsOpen) ControlsButton(exercise.metrics.running,exercise.saved,{haptics.tick();controlsOpen=true},
                    pause=if(exercise.metrics.running && switching==null) ({haptics.tick();session.pause()}) else null)
            })
        ControlsPanel(controlsOpen,{controlsOpen=false}) {
            if(switching==null) MeasurementControls(exercise,consent,paused,BuildConfig.DEBUG,{consent=it},
                {haptics.confirm();session.start(consent || exercise.id!=null)},{haptics.tick();session.pause()})
            if(exercise.id==null && exercise.switching==null) {
                if(exercise.rules.demo) {
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        FilterChip(exercise.rules.kind==ExerciseKind.ELBOW_FLEXION,{haptics.tick();session.select(ExerciseKind.ELBOW_FLEXION,exercise.rules.side)},label={Text(stringResource(R.string.elbow_flexion))})
                        FilterChip(exercise.rules.kind==ExerciseKind.SHOULDER_ABDUCTION,{haptics.tick();session.select(ExerciseKind.SHOULDER_ABDUCTION,exercise.rules.side)},label={Text(stringResource(R.string.shoulder_abduction))})
                    }
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        BodySide.entries.forEach {side -> FilterChip(exercise.rules.side==side,{haptics.tick();session.select(exercise.rules.kind,side)},label={Text(stringResource(if(side==BodySide.LEFT) R.string.left_side else R.string.right_side))})}
                    }
                }
                exercise.cached.filter {it.usableAt() && it.versionId!=exercise.rules.prescriptionVersionId}.forEach {cached ->
                    val rules=ExerciseJson.rules(cached.rulesJson)
                    OutlinedButton({session.usePrescription(cached)},Modifier.heightIn(min=48.dp)) {
                        Text(stringResource(R.string.use_cached_prescription,rules.displayName(),rules.sideText()))
                    }
                }
            }
            if(switching==null && exercise.id==null && !exercise.saved && permission && prescribed) RecordChoice(record) {on ->
                haptics.tick()
                if(!on) record=false else if(prompt.agreed) turnOnRecording() else askingToRecord=true
            }
            // A reminder of the movement before starting. Once running, the patient follows their own measured movement instead.
            if(!exercise.metrics.running) GuideStage(guideMotion(exercise.rules),exerciseName,Modifier.height(220.dp),dark=true)
            RepSoundToggle(voice) {haptics.tick(); voice=it; voiceSetting.enabled=it}
            FinishSoundToggle(finishSound) {haptics.tick(); finishSound=it; finishSetting.enabled=it}
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                OutlinedButton({haptics.tick();front=!front; display=null; error=null},modifier=Modifier.weight(1f).heightIn(min=52.dp),shape=MaterialTheme.shapes.medium) {
                    Icon(Icons.Default.Refresh,null,Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text(stringResource(R.string.switch_camera),textAlign=TextAlign.Center)
                }
                OutlinedButton({haptics.tick();if(!paused) session.interrupt(); paused=!paused},modifier=Modifier.weight(1f).heightIn(min=52.dp),enabled=!exercise.saving,shape=MaterialTheme.shapes.medium) {
                    Text(stringResource(if(paused) R.string.resume_camera else R.string.pause_camera),textAlign=TextAlign.Center)
                }
            }
            if(exercise.recoverable!=null && exercise.id==null && exercise.switching==null) TextButton({session.restore()},Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.recover_interrupted))}
            if(exercise.saved) {
                FeedbackNotice(R.string.session_saved_local)
                OutlinedButton({finishRecording(); session.newSession(); consent=false; record=prompt.agreed && prescribed; recordedRun=false},Modifier.fillMaxWidth().heightIn(min=52.dp)) {Text(stringResource(R.string.new_session))}
            }
            if(exercise.error) FeedbackNotice(R.string.local_save_failed,error=true)
            if(!exercise.rules.demo && exercise.cached.none {it.versionId==exercise.rules.prescriptionVersionId && it.usableAt()}) Text(stringResource(R.string.assignment_expired),color=MaterialTheme.colorScheme.error)
            if(exercise.id!=null && !exercise.metrics.running && !exercise.saved) TextButton({finishRecording();session.newSession();consent=false;record=prompt.agreed && prescribed;recordedRun=false},enabled=!exercise.saving,modifier=Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.new_session))}
            // Between sides there is a set to finish too: its first side is already saved.
            val finishable=(exercise.id!=null || exercise.switching!=null) && !exercise.saved
            ActionButton(if(finishable) R.string.finish_save_session else R.string.finish_camera,
                {if(finishable) {exitRequested=true; session.finish()} else onBack()},busy=exercise.saving,busyLabel=R.string.saving_session,
                outlined=!finishable)
            if(diagnostics?.let {PerformancePolicy.slow(it)}==true) FeedbackNotice(R.string.camera_slow_warning,error=true)
            SessionCalculations(shown!=null,exercise.rules,exercise.metrics)
            exercise.cached.firstOrNull {it.versionId==exercise.rules.prescriptionVersionId}?.let {
                Text(it.instructions,style=MaterialTheme.typography.bodyMedium,color=Color.White)
            }
            Text(stringResource(if(exercise.rules.demo) R.string.demo_assessment_notice else R.string.prescribed_assessment_notice),style=MaterialTheme.typography.bodySmall,color=Motion.NightInk)
            Text(stringResource(R.string.camera_setup),style=MaterialTheme.typography.bodySmall,color=Motion.NightInk)
            Text(stringResource(R.string.session_metrics,exercise.metrics.romDegrees?.let {"%.1f".format(it)} ?: "--",exercise.metrics.incomplete,exercise.metrics.durationMs/1000),
                style=MaterialTheme.typography.bodySmall,color=Motion.NightInk)
            if(BuildConfig.DEBUG) {
                if(shown!=null) Text(stringResource(R.string.inference_summary,shown.latency,shown.bitmap.width,shown.bitmap.height),style=MaterialTheme.typography.labelSmall,color=Motion.NightInk)
                diagnostics?.let {Text(stringResource(R.string.diagnostics_summary,"%.1f".format(it.fps),it.p95LatencyMs,thermalStatus),style=MaterialTheme.typography.labelSmall,color=Motion.NightInk)}
            }
        }
    }
    if(askingToRecord || appAsking) RecordConsentDialog(
        dismiss={if(appAsking && !askingToRecord) savePrompt(RecordPrompts.declined(prompt,System.currentTimeMillis())); answered=true; askingToRecord=false},
        never=if(appAsking && !askingToRecord && prompt.declines>0) ({savePrompt(RecordPrompts.neverAsk(prompt)); answered=true}) else null) {
        answered=true; askingToRecord=false; savePrompt(RecordPrompts.accepted(prompt)); turnOnRecording()
    }
    }
}

/**
 * The floating button over the camera that opens the session controls. While measuring it also offers Pause,
 * so stopping never takes two taps.
 */
@Composable private fun ControlsButton(running:Boolean,saved:Boolean,open:()->Unit,pause:(()->Unit)?) {
    Row(horizontalArrangement=Arrangement.spacedBy(10.dp),verticalAlignment=Alignment.CenterVertically) {
        val pulse by rememberInfiniteTransition(label="controls").animateFloat(1f,.35f,
            infiniteRepeatable(tween(900,easing=FastOutSlowInEasing),RepeatMode.Reverse),label="controls-dot")
        Surface(open,Modifier.heightIn(min=56.dp),shape=RoundedCornerShape(50),color=Motion.NightPanel,contentColor=Color.White,
            border=BorderStroke(1.dp,Motion.NightLine),shadowElevation=6.dp) {
            Row(Modifier.padding(horizontal=20.dp,vertical=14.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                Canvas(Modifier.size(10.dp).alpha(if(running) pulse else 1f)) {
                    drawCircle(when {running -> Color(0xFFFF6B5E); saved -> Motion.SproutBright; else -> Motion.NightInk})
                }
                Text(stringResource(R.string.camera_controls_open),style=MaterialTheme.typography.titleSmall)
                Icon(Icons.Default.KeyboardArrowUp,null,Modifier.size(20.dp))
            }
        }
        pause?.let {
            Surface(it,Modifier.heightIn(min=56.dp),shape=RoundedCornerShape(50),color=Color.White,contentColor=Motion.Night,shadowElevation=6.dp) {
                Text(stringResource(R.string.pause_measurement),Modifier.padding(horizontal=20.dp,vertical=16.dp),style=MaterialTheme.typography.titleSmall)
            }
        }
    }
}

/** A floating window over the camera, holding everything that is read or set rather than watched while moving. */
@Composable private fun ControlsPanel(open:Boolean,close:()->Unit,content:@Composable ColumnScope.()->Unit) {
    val maxHeight=(LocalConfiguration.current.screenHeightDp*.82f).dp
    Box(Modifier.fillMaxSize()) {
        AnimatedVisibility(open,enter=fadeIn(),exit=fadeOut()) {
            // Tapping the camera around the panel closes it, like the system's own sheets.
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha=.35f)).pointerInput(close) {detectTapGestures {close()}})
        }
        AnimatedVisibility(open,Modifier.align(Alignment.BottomCenter),enter=slideInVertically {it}+fadeIn(),exit=slideOutVertically {it}+fadeOut()) {
            Surface(Modifier.padding(12.dp).widthIn(max=640.dp).fillMaxWidth().heightIn(max=maxHeight),shape=RoundedCornerShape(28.dp),
                color=Motion.Night,border=BorderStroke(1.dp,Motion.NightLine),shadowElevation=12.dp) {
                Column {
                    Row(Modifier.fillMaxWidth().padding(start=20.dp,end=8.dp,top=8.dp),verticalAlignment=Alignment.CenterVertically) {
                        Text(stringResource(R.string.camera_controls_title),Modifier.weight(1f).semantics {heading()},
                            style=MaterialTheme.typography.titleMedium,color=Color.White)
                        IconButton(close,Modifier.size(48.dp)) {
                            Icon(Icons.Default.KeyboardArrowDown,stringResource(R.string.camera_controls_close),tint=Color.White)
                        }
                    }
                    Column(Modifier.verticalScroll(rememberScrollState()).padding(start=16.dp,end=16.dp,bottom=16.dp),
                        verticalArrangement=Arrangement.spacedBy(12.dp),content=content)
                }
            }
        }
    }
}

/** The recorder in use for this run and the sessions it has shown. Held across recompositions, never across screens. */
private class ActiveRecording {
    var recorder:SessionRecorder?=null
    val sessions=mutableListOf<String>()
    var live by mutableStateOf(false)
}

/** The switch for this one session, with a short line under it while it is off (#175): never a pop-up, and Start stays free. */
@Composable internal fun RecordChoice(on:Boolean,change:(Boolean)->Unit) {
    Surface(shape=MaterialTheme.shapes.large,color=Motion.NightPanel) {
        Column {
            Row(Modifier.fillMaxWidth().toggleable(on,role=Role.Switch,onValueChange=change).padding(16.dp),verticalAlignment=Alignment.CenterVertically,
                horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.video_record),style=MaterialTheme.typography.titleSmall,color=Color.White)
                    Text(stringResource(R.string.video_record_detail),style=MaterialTheme.typography.bodySmall,color=Motion.NightInk)
                }
                Switch(on,null)
            }
            if(!on) Text(stringResource(R.string.video_record_off_note),Modifier.padding(start=16.dp,end=16.dp,bottom=14.dp).testTag("record_off_note"),
                style=MaterialTheme.typography.bodySmall,color=Motion.SproutBright)
        }
    }
}

/**
 * The recording's own agreement, separate from movement summaries. It leads with why recording helps (#175). When the app asks
 * again after Not now, [never] offers to stop asking.
 */
@Composable internal fun RecordConsentDialog(dismiss:()->Unit,never:(()->Unit)?=null,accept:()->Unit) {
    AlertDialog(dismiss,title={Text(stringResource(R.string.video_consent_title))},
        text={RecordConsentText()},
        confirmButton={Button(accept,Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.video_consent_accept))}},
        dismissButton={
            Row(horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                never?.let {TextButton(it,Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.video_never_ask))}}
                OutlinedButton(dismiss,Modifier.heightIn(min=48.dp)) {Text(stringResource(R.string.video_consent_decline))}
            }
        })
}

/** What the question says: why recording helps first, then what is recorded, where it stays and for how long (#175). */
@Composable internal fun RecordConsentText() {
    Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.video_consent_benefit),style=MaterialTheme.typography.bodyLarge,fontWeight=FontWeight.SemiBold)
        listOf(R.string.video_consent_point1,R.string.video_consent_point2,R.string.video_consent_point3,R.string.video_consent_point4,R.string.video_consent_point5)
            .forEach {Text("• "+stringResource(it),style=MaterialTheme.typography.bodyMedium)}
    }
}

internal fun TrackingQuality.label()=when(this) {
    TrackingQuality.NO_PERSON -> R.string.quality_no_person
    TrackingQuality.MULTIPLE_PEOPLE -> R.string.quality_multiple
    TrackingQuality.LOW_CONFIDENCE -> R.string.quality_confidence
    TrackingQuality.OUT_OF_FRAME -> R.string.quality_frame
    TrackingQuality.DEGENERATE -> R.string.quality_geometry
    TrackingQuality.OUTLIER -> R.string.quality_outlier
    TrackingQuality.POSITIONING -> R.string.quality_positioning
    TrackingQuality.TRUNK_LEAN -> R.string.quality_lean
    TrackingQuality.READY -> R.string.quality_ready
    TrackingQuality.PAUSED -> R.string.camera_paused
}
