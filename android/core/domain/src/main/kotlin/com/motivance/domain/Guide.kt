package com.motivance.domain

import java.text.Normalizer
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Moti's answers, found by matching words on this phone. There is no AI and no request: the same question always gets the same
 * written answer. The web has the same rules in match.ts, and both answer shared/guide/questions.json the same way.
 */
data class GuideText(val en:String,val fil:String) {fun shown(filipino:Boolean)=if(filipino) fil else en}
/** A page an answer can open. `route` is null for a page only the web has. */
data class GuidePlace(val id:String,val name:GuideText,val route:String?)
data class GuideTopic(val id:String,val roles:Set<UserRole>,val place:String?,val title:GuideText,val steps:List<GuideText>,val keywords:String)
data class GuideContent(val ignore:Set<String>,val health:Set<String>,val greetings:Set<String>,val thanks:Set<String>,
    val places:Map<UserRole,List<GuidePlace>>,val starters:Map<UserRole,List<String>>,val topics:List<GuideTopic>)

sealed interface GuideReply {
    data class Answer(val topic:GuideTopic,val related:List<GuideTopic>):GuideReply
    data class NoAnswer(val related:List<GuideTopic>):GuideReply
    data object Health:GuideReply
    data object Greeting:GuideReply
    data object Thanks:GuideReply
}

class Guide(private val content:GuideContent) {
    private class Entry(val topic:GuideTopic,val title:List<String>,val keywords:List<String>,val asked:List<String>)
    private class Ranked(val topic:GuideTopic,val score:Double,val share:Double)

    private val index=content.topics.map {topic ->
        Entry(topic,useful("${topic.title.en} ${topic.title.fil}"),useful(topic.keywords),listOf(topic.title.en,topic.title.fil).map {words(it).distinct().joinToString(" ")})
    }
    private fun useful(text:String)=words(text).distinct().filter {it !in content.ignore}
    private fun entries(role:UserRole)=index.filter {role in it.topic.roles}
    private fun strongest(word:String,against:List<String>)=against.fold(0.0) {best,other -> max(best,likeness(word,other))}

    fun topicsFor(role:UserRole)=entries(role).map {it.topic}

    /** The role's topics that share a word with `meant`, best first. `share` is how much of the question the topic accounts for. */
    private fun rank(role:UserRole,meant:List<String>):List<Ranked> {
        val entries=entries(role)
        val points=entries.map {entry -> meant.map {max(3*strongest(it,entry.title),2*strongest(it,entry.keywords))}}
        // A word many topics share says little about which one is meant.
        val rarity=meant.indices.map {at -> sqrt(max(1,points.count {it[at]>0}).toDouble())}
        return entries.mapIndexed {at,entry ->
            Ranked(entry.topic,points[at].foldIndexed(0.0) {word,sum,point -> sum+point/rarity[word]},points[at].count {it>0}.toDouble()/max(1,meant.size))
        }.filter {it.score>0}.sortedByDescending {it.score}
    }

    /** What someone who asked about `topic` may want next: the topics most like it, not merely like the words they typed. */
    fun relatedTo(role:UserRole,topic:GuideTopic)=rank(role,useful(topic.keywords).take(LONGEST)).map {it.topic}.filter {it.id!=topic.id}.take(3)

    fun ask(role:UserRole,text:String):GuideReply {
        val said=words(text).distinct().take(LONGEST)
        val unwell=said.any {it in content.health}
        // A patient's health question is never answered as a question about the app, whatever else it mentions.
        if(unwell && role==UserRole.PATIENT) return GuideReply.Health
        val meant=said.filter {it !in content.ignore}
        if(meant.isNotEmpty() && meant.all {it in content.greetings}) return GuideReply.Greeting
        if(meant.isNotEmpty() && meant.all {it in content.thanks}) return GuideReply.Thanks

        // A suggested question always gets its own answer, even one made only of common words.
        val whole=said.joinToString(" ")
        val ranked=rank(role,meant)
        val topic=entries(role).firstOrNull {whole in it.asked}?.topic ?: ranked.firstOrNull()?.takeIf {it.share>=.5}?.topic
        if(topic!=null) return GuideReply.Answer(topic,relatedTo(role,topic))
        if(unwell) return GuideReply.Health
        return GuideReply.NoAnswer(if(ranked.isNotEmpty()) ranked.take(3).map {it.topic} else suggestions(role,null).take(3))
    }

    /** Questions to offer before anything is typed: the current page's first, then the role's most useful. */
    fun suggestions(role:UserRole,place:String?):List<GuideTopic> {
        val topics=topicsFor(role)
        val starters=content.starters[role].orEmpty().flatMap {id -> topics.filter {it.id==id}}
        return (topics.filter {place!=null && it.place==place}+starters).distinct().take(4)
    }

    fun place(role:UserRole,id:String?)=content.places[role].orEmpty().firstOrNull {it.id==id}
    fun placeAt(role:UserRole,route:String)=content.places[role].orEmpty().firstOrNull {it.route==route}

    companion object {
        private const val LONGEST=40
        private val marks=Regex("\\p{M}")
        private val separators=Regex("[^a-z0-9]+")

        /** Lower case, without accents, punctuation or single letters. */
        fun words(text:String)=Normalizer.normalize(text,Normalizer.Form.NFD).replace(marks,"").lowercase().split(separators).filter {it.length>1}

        /** How alike two words are: the same, one the beginning of the other, or a typing slip apart. */
        internal fun likeness(a:String,b:String):Double = when {
            a==b -> 1.0
            min(a.length,b.length)>=4 && (a.startsWith(b) || b.startsWith(a)) -> .8
            min(a.length,b.length)>=5 && oneSlip(a,b) -> .6
            else -> 0.0
        }

        /** One letter added, dropped, changed, or swapped with its neighbour. */
        private fun oneSlip(a:String,b:String):Boolean {
            if(abs(a.length-b.length)>1) return false
            val short=if(a.length<=b.length) a else b; val long=if(a.length<=b.length) b else a
            var start=0
            while(start<short.length && short[start]==long[start]) start++
            if(short.length<long.length) return short.substring(start)==long.substring(start+1)
            if(short.drop(start+1)==long.drop(start+1)) return true
            return start+1<short.length && short[start]==long[start+1] && short[start+1]==long[start] && short.drop(start+2)==long.drop(start+2)
        }
    }
}
