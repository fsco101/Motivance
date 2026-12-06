package com.motivance.feature.exercise

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.motivance.R
import com.motivance.data.local.ChatMediaStore
import com.motivance.data.local.MediaProblem
import com.motivance.designsystem.*
import com.motivance.domain.*
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.File
import java.io.IOException
import java.util.UUID
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class DemoStep {PREPARING,UPLOADING}
data class DemoWork(val exerciseId:String,val step:DemoStep,val progress:Float)
/** [videos] by exercise, null until loaded. [failed] is the exercise whose last upload failed, so its card says so. */
data class DemoVideoState(val videos:Map<String,DemoVideo>?=null,val loadFailed:Boolean=false,val working:DemoWork?=null,val failed:String?=null)

/** The therapist's words for why an upload failed, the same as demoRefusalKey on the web. */
fun demoRefusal(error:Throwable)=when {
    error is MediaProblem && error.code=="chat_media_too_large" -> R.string.demo_error_too_large
    error is MediaProblem -> R.string.demo_error_unreadable
    error is RemoteFailure && error.code=="demo_video_too_large" -> R.string.demo_error_too_large
    error is RemoteFailure && error.code=="demo_video_rate_limited" -> R.string.demo_error_rate
    error is IOException -> R.string.demo_error_offline
    else -> R.string.demo_error_failed
}

/**
 * A therapist's own demonstration videos (#178): make a chosen or recorded video smaller on the phone, send it in the server's two
 * steps, and show it in place of their earlier one for the exercise. The phone's copy is removed once it has been sent or refused.
 */
@HiltViewModel class DemoVideoViewModel @Inject constructor(private val repository:DemoVideoRepository,private val media:ChatMediaStore,
    private val toasts:Toaster):ViewModel() {
    private val mutable=MutableStateFlow(DemoVideoState())
    val state=mutable.asStateFlow()
    private var owner:String?=null

    fun configure(account:String?) {
        if(account==owner) return
        owner=account; mutable.value=DemoVideoState()
        if(account!=null) refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            try {val found=repository.loadDemoVideos(); mutable.update {it.copy(videos=found.associateBy(DemoVideo::exerciseId),loadFailed=false)}}
            catch(e:CancellationException) {throw e} catch(_:Exception) {mutable.update {it.copy(loadFailed=true)}}
        }
    }

    fun upload(exerciseId:String,uri:String) {
        val account=owner ?: return
        if(mutable.value.working!=null) return
        mutable.update {it.copy(working=DemoWork(exerciseId,DemoStep.PREPARING,0f),failed=null)}
        viewModelScope.launch {
            var draft:MediaDraft?=null
            try {
                draft=media.prepareDemoVideo(account,uri) {share -> mutable.update {it.copy(working=DemoWork(exerciseId,DemoStep.PREPARING,share))}}
                mutable.update {it.copy(working=DemoWork(exerciseId,DemoStep.UPLOADING,0f))}
                val id=UUID.randomUUID().toString()
                val places=repository.startDemoVideo(id,exerciseId,draft.width,draft.height,draft.durationMs ?: 1)
                repository.uploadDemoFile(places.mediaPath,draft.file,"video/mp4")
                mutable.update {it.copy(working=DemoWork(exerciseId,DemoStep.UPLOADING,.9f))}
                repository.uploadDemoFile(places.previewPath,draft.preview,"image/jpeg")
                val published=repository.publishDemoVideo(id)
                mutable.update {it.copy(videos=(it.videos.orEmpty()+(exerciseId to published)),working=null)}
                toasts.show(R.string.demo_saved)
            } catch(e:CancellationException) {throw e}
            catch(e:Exception) {
                mutable.update {it.copy(working=null,failed=exerciseId)}
                toasts.show(demoRefusal(e),ToastTone.ERROR)
            } finally {draft?.let {media.discard(it)}}
        }
    }

    fun remove(exerciseId:String) {
        viewModelScope.launch {
            try {
                repository.removeDemoVideo(exerciseId)
                mutable.update {it.copy(videos=it.videos.orEmpty()-exerciseId)}
                toasts.show(R.string.demo_removed)
            } catch(e:CancellationException) {throw e} catch(_:Exception) {toasts.show(R.string.demo_error_failed,ToastTone.ERROR)}
        }
    }

    suspend fun link(video:DemoVideo):String?=runCatching {repository.demoVideoLink(video.mediaPath)}.getOrNull()
}

/**
 * The therapist's demonstration videos, one card per exercise they can prescribe. [choose] and [record] start the phone's picker
 * or camera for one exercise; the screen itself holds no state, so it can be tested on its own.
 */
@Composable fun DemoVideosScreen(catalogue:List<CatalogueExercise>,state:DemoVideoState,choose:(CatalogueExercise)->Unit,record:(CatalogueExercise)->Unit,
    watch:(DemoVideo)->Unit,remove:(CatalogueExercise)->Unit) {
    var removing by remember {mutableStateOf<CatalogueExercise?>(null)}
    PageHeader(R.string.demo_title,R.string.demo_detail)
    ClinicalCard {
        Text(stringResource(R.string.demo_limits),style=MaterialTheme.typography.bodyMedium)
        listOf(R.string.demo_notice1,R.string.demo_notice2,R.string.demo_notice3).forEach {Text("• "+stringResource(it),style=MaterialTheme.typography.bodyMedium)}
    }
    when {
        state.videos==null && state.loadFailed -> FeedbackNotice(R.string.demo_error_failed,error=true)
        state.videos==null -> LoadingNotice(R.string.ui_loading_workspace)
        else -> catalogue.filter {it.selectable}.forEach {exercise ->
            val video=state.videos[exercise.exerciseId]
            val working=state.working?.takeIf {it.exerciseId==exercise.exerciseId}
            val busy=state.working!=null
            ClinicalCard(Modifier.testTag("demo_${exercise.exerciseId}")) {
                Text(exercise.displayName(),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
                Text(if(video!=null) stringResource(R.string.demo_has_video,durationText(video.durationMs)) else stringResource(R.string.demo_no_video),
                    style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
                if(working!=null) {
                    Text(stringResource(if(working.step==DemoStep.PREPARING) R.string.demo_preparing else R.string.demo_uploading,(working.progress*100).toInt()),
                        style=MaterialTheme.typography.bodyMedium,modifier=Modifier.semantics {liveRegion=LiveRegionMode.Polite})
                    LinearProgressIndicator(progress={working.progress},modifier=Modifier.fillMaxWidth())
                } else {
                    if(state.failed==exercise.exerciseId) FeedbackNotice(R.string.demo_failed_here,error=true)
                    if(video!=null) ActionButton(R.string.demo_watch,{watch(video)},outlined=true)
                    ActionButton(if(video!=null) R.string.demo_replace_choose else R.string.demo_choose,{choose(exercise)},enabled=!busy,outlined=video!=null)
                    ActionButton(R.string.demo_record,{record(exercise)},enabled=!busy,outlined=true)
                    if(video!=null) TextButton({removing=exercise},Modifier.fillMaxWidth().heightIn(min=48.dp),enabled=!busy) {Text(stringResource(R.string.demo_remove))}
                }
            }
        }
    }
    removing?.let {exercise ->
        AlertDialog(onDismissRequest={removing=null},title={Text(stringResource(R.string.demo_remove_title,exercise.displayName()))},text={Text(stringResource(R.string.demo_remove_detail))},
            confirmButton={TextButton({removing=null; remove(exercise)}) {Text(stringResource(R.string.demo_remove))}},
            dismissButton={TextButton({removing=null}) {Text(stringResource(R.string.cancel_action))}})
    }
}

/**
 * The screen with the phone's picker and camera attached. A recording goes to the cache folder the camera app may write to, and is
 * deleted once it has been made smaller. The camera is asked for only the first time.
 */
@Composable fun DemoVideosRoute(catalogue:List<CatalogueExercise>,vm:DemoVideoViewModel,watch:(DemoVideo)->Unit) {
    val context=LocalContext.current
    val toaster=LocalToaster.current
    val state by vm.state.collectAsState()
    var target by rememberSaveable {mutableStateOf<String?>(null)}
    var capture by rememberSaveable {mutableStateOf<String?>(null)}
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) {uri -> val exercise=target; if(uri!=null && exercise!=null) vm.upload(exercise,uri.toString())}
    val camera=rememberLauncherForActivityResult(ActivityResultContracts.CaptureVideo()) {ok -> val exercise=target; val made=capture; if(ok && exercise!=null && made!=null) vm.upload(exercise,made)}
    fun shoot() {
        val file=File(context.cacheDir,"chat-capture/${UUID.randomUUID()}.mp4").apply {parentFile?.mkdirs()}
        val uri=FileProvider.getUriForFile(context,"${context.packageName}.files",file)
        capture=uri.toString(); camera.launch(uri)
    }
    val permission=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {granted ->
        if(granted) shoot() else toaster.show(R.string.chat_media_camera_denied,ToastTone.ERROR)
    }
    DemoVideosScreen(catalogue,state,
        choose={target=it.exerciseId; picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly))},
        record={target=it.exerciseId
            if(ContextCompat.checkSelfPermission(context,Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED) shoot() else permission.launch(Manifest.permission.CAMERA)},
        watch=watch,remove={vm.remove(it.exerciseId)})
}
