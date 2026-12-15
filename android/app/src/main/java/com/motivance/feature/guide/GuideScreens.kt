package com.motivance.feature.guide

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.motivance.R
import com.motivance.designsystem.appInFilipino
import com.motivance.domain.*

private const val LONGEST_QUESTION=200
/** Pages with nothing Moti's button could cover. A form's last step, a conversation's Send and the camera are not among them. */
private val GUIDE_ROUTES=setOf("HOME","EXERCISES","BOOKINGS","PROGRESS","PROFILE","PATIENTS","SCHEDULE","NOTIFICATIONS","MESSAGES","PATIENT_DETAIL","COLLEAGUE_PATIENT","DEMO_VIDEOS","LOCAL_HISTORY")

/** Every signed-in role has the guide except the administrator (the owner's decision). */
internal fun guideShown(route:String,role:UserRole,signedIn:Boolean)=signedIn && role!=UserRole.ADMIN && route in GUIDE_ROUTES

/** Follows a page's scrolling, so the button can step aside while someone reads on and return on the way back up. */
internal class GuideScroll:NestedScrollConnection {
    var away by mutableStateOf(false)
    override fun onPostScroll(consumed:Offset,available:Offset,source:NestedScrollSource):Offset {
        if(consumed.y<-2f) away=true else if(consumed.y>2f) away=false
        return Offset.Zero
    }
}

/** Moti's head, floating over the page's lower corner. */
@Composable internal fun GuideButton(shown:Boolean,onClick:()->Unit) {
    val label=stringResource(R.string.moti_ask)
    AnimatedVisibility(shown,enter=fadeIn(tween(160))+slideInVertically(tween(200)) {it},exit=fadeOut(tween(120))+slideOutVertically(tween(180)) {it}) {
        Surface(onClick,Modifier.size(56.dp).testTag("moti-button").semantics {contentDescription=label},shape=CircleShape,
            color=MaterialTheme.colorScheme.primaryContainer,border=BorderStroke(1.dp,MaterialTheme.colorScheme.outline),shadowElevation=6.dp) {
            Box(contentAlignment=Alignment.Center) {Image(painterResource(R.drawable.ic_moti_head),null,Modifier.size(40.dp))}
        }
    }
}

/** The chat as a sheet over the page. Opening a page from an answer closes it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun GuideSheet(vm:GuideViewModel,route:String,onOpen:(String)->Unit,onDismiss:()->Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) {vm.load()}
    ModalBottomSheet(onDismiss,sheetState=rememberModalBottomSheetState(skipPartiallyExpanded=true),containerColor=MaterialTheme.colorScheme.surface,dragHandle=null) {
        GuideChat(state,route,vm::ask,vm::ask,onOpen,onDismiss,Modifier.fillMaxHeight(.9f))
    }
}

@Composable internal fun GuideChat(state:GuideState,route:String,ask:(String)->Unit,askTopic:(GuideTopic)->Unit,onOpen:(String)->Unit,onDismiss:()->Unit,modifier:Modifier=Modifier) {
    val role=state.role ?: return
    val suggested=state.guide?.let {it.suggestions(role,it.placeAt(role,route)?.id)}.orEmpty()
    var draft by rememberSaveable {mutableStateOf("")}
    val send={if(draft.isNotBlank() && state.guide!=null) {ask(draft); draft=""}}
    Column(modifier.fillMaxWidth().imePadding()) {
        Row(Modifier.fillMaxWidth().padding(start=20.dp,end=8.dp,top=12.dp,bottom=8.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
            Image(painterResource(R.drawable.ic_moti_head),null,Modifier.size(44.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.moti_name),style=MaterialTheme.typography.titleLarge,modifier=Modifier.semantics {heading()})
                Text(stringResource(R.string.moti_about),style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
            }
            IconButton(onDismiss,Modifier.size(48.dp)) {Icon(Icons.Default.Close,stringResource(R.string.video_close))}
        }
        HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
        val scroll=rememberScrollState()
        var latest by remember {mutableIntStateOf(0)}
        // The newest question goes to the top of the chat, so a long answer is read from its beginning.
        LaunchedEffect(state.turns.size) {if(state.turns.isNotEmpty()) {withFrameNanos {}; scroll.animateScrollTo(latest)}}
        Column(Modifier.weight(1f).fillMaxWidth().testTag("moti-chat").verticalScroll(scroll).padding(horizontal=20.dp,vertical=16.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
            Said(stringResource(R.string.moti_hello))
            if(state.turns.isEmpty()) Questions(suggested,askTopic)
            state.turns.forEachIndexed {at,turn ->
                val last=at==state.turns.lastIndex
                Column(Modifier.fillMaxWidth().then(if(last) Modifier.onGloballyPositioned {latest=it.positionInParent().y.toInt()} else Modifier),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                    val asked=turn.typed ?: turn.tapped?.title?.shown(appInFilipino()).orEmpty()
                    val spoken=stringResource(R.string.moti_you_asked,asked)
                    Surface(Modifier.align(Alignment.End).widthIn(max=300.dp),shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.primary,contentColor=MaterialTheme.colorScheme.onPrimary) {
                        Text(asked,Modifier.padding(horizontal=16.dp,vertical=10.dp).semantics {contentDescription=spoken},style=MaterialTheme.typography.bodyMedium)
                    }
                    Answer(state.guide,role,turn.reply,last,onOpen)
                    if(last) Questions(when(val reply=turn.reply) {
                        is GuideReply.Answer -> reply.related
                        is GuideReply.NoAnswer -> reply.related
                        GuideReply.Health -> emptyList()
                        else -> suggested
                    },askTopic)
                }
            }
        }
        HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
        Column(Modifier.padding(start=20.dp,end=12.dp,top=10.dp,bottom=10.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            val label=stringResource(R.string.moti_question)
            Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                OutlinedTextField(draft,{draft=it.take(LONGEST_QUESTION)},Modifier.weight(1f).testTag("moti-question").semantics {contentDescription=label},singleLine=true,shape=MaterialTheme.shapes.medium,
                    placeholder={Text(stringResource(R.string.moti_placeholder))},
                    keyboardOptions=KeyboardOptions(capitalization=KeyboardCapitalization.Sentences,imeAction=ImeAction.Send),keyboardActions=KeyboardActions(onSend={send()}))
                IconButton(send,Modifier.size(48.dp),enabled=draft.isNotBlank() && state.guide!=null) {Icon(Icons.AutoMirrored.Filled.Send,stringResource(R.string.moti_send),tint=if(draft.isNotBlank()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)}
            }
            Text(stringResource(if(role==UserRole.PATIENT) R.string.moti_note_patient else R.string.moti_note),style=MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable private fun Said(text:String) = Bubble {Text(text,style=MaterialTheme.typography.bodyMedium)}

@Composable private fun Bubble(modifier:Modifier=Modifier,caution:Boolean=false,content:@Composable ColumnScope.()->Unit) {
    Surface(modifier.widthIn(max=420.dp),shape=MaterialTheme.shapes.large,
        color=if(caution) MaterialTheme.colorScheme.tertiaryContainer else MaterialTheme.colorScheme.surfaceContainer,
        contentColor=if(caution) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.onSurface) {
        Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
    }
}

@Composable private fun Answer(guide:Guide?,role:UserRole,reply:GuideReply,last:Boolean,onOpen:(String)->Unit) {
    val filipino=appInFilipino()
    val steps=when(reply) {
        is GuideReply.Answer -> reply.topic.steps.map {it.shown(filipino)}
        GuideReply.Health -> listOf(stringResource(if(role==UserRole.PATIENT) R.string.moti_health_patient else R.string.moti_health_staff))
        GuideReply.Greeting -> listOf(stringResource(R.string.moti_greeting))
        GuideReply.Thanks -> listOf(stringResource(R.string.moti_thanks))
        is GuideReply.NoAnswer -> listOf(stringResource(R.string.moti_none))
    }
    val place=guide?.place(role,when {reply is GuideReply.Answer -> reply.topic.place;reply==GuideReply.Health && role==UserRole.PATIENT -> "messages";else -> null})
    // A screen reader speaks the newest answer when it arrives.
    Bubble(if(last) Modifier.semantics {liveRegion=LiveRegionMode.Polite} else Modifier,caution=reply==GuideReply.Health) {
        steps.forEachIndexed {at,step ->
            Row(Modifier.semantics(mergeDescendants=true) {},horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                if(steps.size>1) Text("${at+1}.",style=MaterialTheme.typography.bodyMedium,fontWeight=FontWeight.Bold,color=MaterialTheme.colorScheme.primary)
                Text(step,style=MaterialTheme.typography.bodyMedium)
            }
        }
        val route=place?.route
        if(place!=null && route!=null) Button({onOpen(route)},Modifier.heightIn(min=48.dp),shape=MaterialTheme.shapes.medium) {Text(stringResource(R.string.moti_open,place.name.shown(filipino)))}
    }
}

@Composable private fun Questions(topics:List<GuideTopic>,ask:(GuideTopic)->Unit) {
    if(topics.isEmpty()) return
    val filipino=appInFilipino()
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)) {
        Text(stringResource(R.string.moti_suggested),style=MaterialTheme.typography.labelLarge,color=MaterialTheme.colorScheme.onSurfaceVariant)
        topics.forEach {topic ->
            OutlinedButton({ask(topic)},Modifier.heightIn(min=48.dp),shape=MaterialTheme.shapes.medium) {Text(topic.title.shown(filipino))}
        }
    }
}
