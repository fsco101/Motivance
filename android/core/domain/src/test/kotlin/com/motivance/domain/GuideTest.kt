package com.motivance.domain

import org.junit.Assert.*
import org.junit.Test

/** The matching rules on a few invented topics. GuideContentTest replays the questions both apps share, on the real answers. */
class GuideTest {
    private fun topic(id:String,title:String,keywords:String,place:String?=null,roles:Set<UserRole> =setOf(UserRole.PATIENT))=
        GuideTopic(id,roles,place,GuideText(title,"$title tl"),listOf(GuideText("Do it.","Gawin.")),keywords)
    private val book=topic("book","How do I book a session?","appointment visit","book")
    private val cancel=topic("cancel","How do I cancel a booking?","appointment remove","bookings")
    private val staff=topic("assign","How do I assign an exercise?","prescribe",roles=setOf(UserRole.THERAPIST))
    private val guide=Guide(GuideContent(setOf("how","do","the","my"),setOf("numb","pain"),setOf("hello"),setOf("thanks"),
        mapOf(UserRole.PATIENT to listOf(GuidePlace("book",GuideText("Book","Mag-book"),"BOOK"),GuidePlace("web",GuideText("Web","Web"),null))),
        mapOf(UserRole.PATIENT to listOf("book")),listOf(book,cancel,staff)))
    private fun answer(text:String,role:UserRole=UserRole.PATIENT)=(guide.ask(role,text) as? GuideReply.Answer)?.topic?.id

    @Test fun readsWordsWithoutAccentsPunctuationOrSingleLetters()=assertEquals(listOf("mag","ulat","nino"),Guide.words("Mag-ulat, Niño! a"))
    @Test fun forgivesOneSlip() {
        for(word in listOf("cancle","cancl","canceel","cansel")) assertEquals(word,"cancel",answer(word))
        assertNull(answer("castle"))
    }
    @Test fun aHealthWordComesFirstForAPatientAndOnlyWhenItIsThatWord() {
        assertEquals(GuideReply.Health,guide.ask(UserRole.PATIENT,"book a session, I have pain"))
        assertNotEquals(GuideReply.Health,guide.ask(UserRole.PATIENT,"my number"))
        assertEquals("assign",answer("assign an exercise for pain",UserRole.THERAPIST))
        assertEquals(GuideReply.Health,guide.ask(UserRole.THERAPIST,"pain"))
    }
    @Test fun greetsAndThanks() {
        assertEquals(GuideReply.Greeting,guide.ask(UserRole.PATIENT,"Hello!"))
        assertEquals(GuideReply.Thanks,guide.ask(UserRole.PATIENT,"thanks"))
    }
    @Test fun offersTopicsWhenItHasNoAnswer() {
        for(text in listOf("","???","how do","weather forecast manila")) assertEquals(text,listOf("book"),(guide.ask(UserRole.PATIENT,text) as GuideReply.NoAnswer).related.map {it.id})
    }
    @Test fun neverAnswersFromAnotherRole() {
        assertNull(answer("assign an exercise"))
        assertTrue(guide.topicsFor(UserRole.ADMIN).isEmpty())
        assertTrue(guide.suggestions(UserRole.ADMIN,null).isEmpty())
    }
    @Test fun suggestsTheCurrentPageFirst()=assertEquals(listOf("cancel","book"),guide.suggestions(UserRole.PATIENT,"bookings").map {it.id})
    @Test fun knowsWhichPageARouteIs() {
        assertEquals("book",guide.placeAt(UserRole.PATIENT,"BOOK")?.id)
        assertNull(guide.placeAt(UserRole.PATIENT,"ASSIGN"))
    }
}
