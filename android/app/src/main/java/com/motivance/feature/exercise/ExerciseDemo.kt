package com.motivance.feature.exercise

import android.content.Context
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.motivance.R
import com.motivance.data.remote.DemoVideoJson
import com.motivance.designsystem.ClinicalCard
import com.motivance.designsystem.Motion
import com.motivance.designsystem.Toaster
import com.motivance.designsystem.ToastTone
import com.motivance.domain.*
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** The patient's videos and choices kept on the phone, so the right demonstration is chosen offline (#180). */
interface ExerciseDemoCache {
    fun read(owner:String):List<ExerciseDemo>?
    fun write(owner:String,demos:List<ExerciseDemo>)
}

class PhoneExerciseDemoCache @Inject constructor(@ApplicationContext context:Context):ExerciseDemoCache {
    private val prefs=context.getSharedPreferences("exercise_demos",Context.MODE_PRIVATE)
    override fun read(owner:String)=prefs.getString(owner,null)?.let {raw -> runCatching {
        val rows=JSONArray(raw)
        (0 until rows.length()).map {val j=rows.getJSONObject(it)
            ExerciseDemo(j.getString("prescription_version_id"),j.getString("exercise_id"),DemoVideoJson.video(j.getJSONObject("video")),DemoChoice.of(j.optString("choice")))}
    }.getOrNull()}
    override fun write(owner:String,demos:List<ExerciseDemo>) {
        val rows=JSONArray(demos.map {d -> JSONObject().put("prescription_version_id",d.prescriptionVersionId).put("exercise_id",d.exerciseId).put("choice",d.choice?.wire ?: JSONObject.NULL)
            .put("video",JSONObject().put("id",d.video.id).put("therapist_id",d.video.therapistId).put("exercise_id",d.video.exerciseId).put("width",d.video.width)
                .put("height",d.video.height).put("duration_ms",d.video.durationMs).put("media_path",d.video.mediaPath).put("preview_path",d.video.previewPath).put("published_at",d.video.publishedAt))})
        prefs.edit().putString(owner,rows.toString()).apply()
    }
}

/**
 * For each of the patient's prescriptions, their therapist's video and the patient's choice (#180), by prescription version. The
 * phone's copy shows at once and offline; the account's replaces it. A choice shows at once, and goes back if it cannot be saved.
 */
@HiltViewModel class ExerciseDemoViewModel @Inject constructor(private val repository:ExerciseDemoRepository,private val cache:ExerciseDemoCache,
    private val toasts:Toaster):ViewModel() {
    private val mutable=MutableStateFlow<Map<String,ExerciseDemo>>(emptyMap())
    val state=mutable.asStateFlow()
    private var owner:String?=null

    fun configure(account:String?) {
        if(account==owner) return
        owner=account
        mutable.value=account?.let(cache::read).orEmpty().associateBy(ExerciseDemo::prescriptionVersionId)
        if(account!=null) refresh()
    }

    fun refresh() {
        val account=owner ?: return
        viewModelScope.launch {
            try {
                val found=repository.loadMyExerciseDemos()
                if(owner==account) {cache.write(account,found); mutable.value=found.associateBy(ExerciseDemo::prescriptionVersionId)}
            } catch(e:CancellationException) {throw e} catch(_:Exception) {}
        }
    }

    fun choose(prescriptionVersionId:String,choice:DemoChoice) {
        val account=owner ?: return
        val demo=mutable.value[prescriptionVersionId] ?: return
        if(demo.choice==choice) return
        // A choice is for the exercise, so every prescription of it follows.
        fun apply(value:DemoChoice?) {
            mutable.update {all -> all.mapValues {(_,d) -> if(d.exerciseId==demo.exerciseId) d.copy(choice=value) else d}}
            cache.write(account,mutable.value.values.toList())
        }
        apply(choice)
        viewModelScope.launch {
            try {repository.setDemoChoice(demo.exerciseId,choice)}
            catch(e:CancellationException) {throw e}
            catch(_:Exception) {if(owner==account) apply(demo.choice); toasts.show(R.string.demo_source_save_failed,ToastTone.ERROR)}
        }
    }

    /** A short-lived link to play, or null without a connection. */
    suspend fun link(video:DemoVideo):String?=runCatching {repository.demoVideoLink(video.mediaPath,DemoVideoLimits.LINK_SECONDS)}.getOrNull()
}

/**
 * The exercise's demonstration with the patient's choice (#180): the therapist's video, muted at first so it never talks over the
 * voice-over and looping like the animation, or [animation]. When the video cannot play, the animation takes its place and says why.
 * [url] is null while the link is being fetched or when there is none.
 */
@Composable fun DemoSourceCard(demo:ExerciseDemo,url:String?,linkFailed:Boolean,choose:(DemoChoice)->Unit,animation:@Composable ()->Unit) {
    var broken by remember(demo.video.id) {mutableStateOf(false)}
    val source=demoSource(true,demo.choice,playable=!linkFailed && !broken)
    ClinicalCard(Modifier.testTag("demo_source")) {
        Text(stringResource(R.string.demo_source_label),style=MaterialTheme.typography.titleSmall)
        Row(Modifier.selectableGroup().fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            listOf(DemoChoice.VIDEO to R.string.demo_source_video,DemoChoice.ANIMATION to R.string.demo_source_animation).forEach {(option,label) ->
                val on=(demo.choice ?: DemoChoice.VIDEO)==option
                FilterChip(on,{if(!on) choose(option)},{Text(stringResource(label))},
                    Modifier.weight(1f).heightIn(min=48.dp).semantics {role=Role.RadioButton; selected=on})
            }
        }
        if(source.shown==DemoChoice.VIDEO && url!=null) DemoVideoPlayer(url,stringResource(R.string.demo_source_video)) {broken=true}
        else if(source.shown==DemoChoice.VIDEO) Box(Modifier.fillMaxWidth().height(220.dp).background(Motion.Night),contentAlignment=Alignment.Center) {CircularProgressIndicator()}
        else animation()
        if(source.unavailable) Text(stringResource(R.string.demo_source_unavailable),style=MaterialTheme.typography.bodyMedium,
            modifier=Modifier.semantics {liveRegion=LiveRegionMode.Polite})
    }
}

/** Plays muted and on repeat; the controls pause it, and Sound turns the therapist's voice on. */
@Composable private fun DemoVideoPlayer(url:String,description:String,failed:()->Unit) {
    var sound by remember {mutableStateOf(false)}
    var player by remember {mutableStateOf<android.media.MediaPlayer?>(null)}
    LaunchedEffect(sound,player) {player?.let {val level=if(sound) 1f else 0f; runCatching {it.setVolume(level,level)}}}
    Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
        AndroidView({context -> VideoView(context).apply {
            contentDescription=description
            val controls=MediaController(context).also {it.setAnchorView(this)}
            setMediaController(controls)
            setOnPreparedListener {mp -> mp.isLooping=true; mp.setVolume(0f,0f); player=mp; start()}
            setOnErrorListener {_,_,_ -> failed(); true}
            setVideoURI(url.toUri())
        }},Modifier.fillMaxWidth().height(220.dp).background(Motion.Night),onRelease={it.stopPlayback(); player=null})
        OutlinedButton({sound=!sound},Modifier.fillMaxWidth().heightIn(min=48.dp),shape=MaterialTheme.shapes.medium) {
            Text(stringResource(if(sound) R.string.demo_source_sound_off else R.string.demo_source_sound_on))
        }
    }
}
