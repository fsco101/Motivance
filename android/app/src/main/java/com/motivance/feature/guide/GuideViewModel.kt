package com.motivance.feature.guide

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.motivance.data.local.GuideJson
import com.motivance.domain.*
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** One question and its answer. A tapped question keeps its topic, so it follows a change of language. */
data class GuideTurn(val typed:String?,val tapped:GuideTopic?,val reply:GuideReply)
data class GuideState(val role:UserRole?=null,val guide:Guide?=null,val turns:List<GuideTurn> =emptyList())

/**
 * The conversation with Moti, in memory only: it survives turning the phone, and ends with the sign-in or the workspace. Nothing
 * asked is saved or sent.
 */
@HiltViewModel class GuideViewModel @Inject constructor(@ApplicationContext private val context:Context):ViewModel() {
    private val mutable=MutableStateFlow(GuideState())
    val state=mutable.asStateFlow()
    private var owner:String?=null

    fun configure(userId:String?,role:UserRole) {
        if(userId==owner && role==mutable.value.role) return
        owner=userId
        mutable.update {it.copy(role=role,turns=emptyList())}
    }

    /** The answers are read from the app the first time someone opens the guide. */
    fun load() {
        if(mutable.value.guide!=null) return
        viewModelScope.launch {
            val guide=withContext(Dispatchers.IO) {Guide(GuideJson.read(context.assets.open(GuideJson.ASSET).bufferedReader().use {it.readText()}))}
            mutable.update {it.copy(guide=guide)}
        }
    }

    fun ask(text:String) = mutable.update {now ->
        val question=text.trim(); val guide=now.guide; val role=now.role
        if(question.isEmpty() || guide==null || role==null) now else now.copy(turns=now.turns+GuideTurn(question,null,guide.ask(role,question)))
    }

    fun ask(topic:GuideTopic) = mutable.update {now ->
        val guide=now.guide; val role=now.role
        if(guide==null || role==null) now else now.copy(turns=now.turns+GuideTurn(null,topic,GuideReply.Answer(topic,guide.relatedTo(role,topic))))
    }
}
