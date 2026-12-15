package com.motivance.feature.guide

import com.motivance.data.local.GuideJson
import com.motivance.domain.*
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test
import java.io.File

/** Asks the real guide every question in shared/guide/questions.json. The web's match.test.ts asks the same ones. */
class GuideContentTest {
    private val root=generateSequence(File(System.getProperty("user.dir")!!).absoluteFile) {it.parentFile}.first {File(it,"shared/guide/questions.json").exists()}
    private val guide=Guide(GuideJson.read(File(root,"android/app/src/main/assets/${GuideJson.ASSET}").readText()))
    private fun GuideReply.id()=when(this) {
        is GuideReply.Answer -> topic.id; is GuideReply.NoAnswer -> "none"; GuideReply.Health -> "health"; GuideReply.Greeting -> "greeting"; GuideReply.Thanks -> "thanks"
    }

    @Test fun answersTheQuestionsBothAppsShare() {
        val rows=JSONArray(File(root,"shared/guide/questions.json").readText())
        val asked=(0 until rows.length()).map(rows::getJSONObject).filter {it.getString("app")!="web"}
        assertTrue(asked.size>50)
        val wrong=asked.mapNotNull {
            val got=guide.ask(UserRole.of(it.getString("role"))!!,it.getString("ask")).id()
            if(got==it.getString("expect")) null else "${it.getString("role")} asks \"${it.getString("ask")}\": expected ${it.getString("expect")}, got $got"
        }
        assertEquals(wrong.joinToString("\n"),0,wrong.size)
    }

    @Test fun answersEveryQuestionItSuggestsInBothLanguages() {
        for(role in UserRole.entries) for(topic in guide.topicsFor(role)) for(title in listOf(topic.title.en,topic.title.fil))
            assertEquals("$role: $title",topic.id,guide.ask(role,title).id())
    }

    @Test fun everyRoleButTheAdministratorHasAnswers() {
        for(role in UserRole.entries) assertEquals(role.name,role!=UserRole.ADMIN,guide.topicsFor(role).isNotEmpty() && guide.suggestions(role,null).isNotEmpty())
    }

    @Test fun aVeryLongQuestionIsStillAnswered() = assertEquals("patient.book",guide.ask(UserRole.PATIENT,"book ".repeat(5000)).id())
}
