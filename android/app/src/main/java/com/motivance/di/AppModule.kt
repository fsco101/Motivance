package com.motivance.di
import com.motivance.domain.AuthRepository
import com.motivance.domain.RehabilitationRepository
import com.motivance.domain.AdministrationRepository
import com.motivance.domain.BookingRepository
import com.motivance.domain.NotificationRepository
import com.motivance.data.push.DeviceTokens
import com.motivance.data.push.FirebaseDeviceTokens
import com.motivance.data.push.PushRegistrar
import com.motivance.data.remote.SupabaseAuthRepository
import com.motivance.domain.PushDevices
import com.motivance.domain.GoogleAccounts
import com.motivance.feature.auth.CredentialManagerAccounts
import com.motivance.domain.ChatRepository
import com.motivance.domain.SessionVideoRepository
import com.motivance.domain.ChatOutbox
import com.motivance.domain.ChatLive
import com.motivance.data.local.RoomChatOutbox
import com.motivance.data.local.ChatMediaFiles
import com.motivance.data.local.ChatMediaStore
import com.motivance.data.remote.LiveChat
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton
@Module @InstallIn(SingletonComponent::class)
abstract class AppModule {
    @Binds @Singleton abstract fun auth(impl: SupabaseAuthRepository): AuthRepository
    @Binds @Singleton abstract fun rehabilitation(impl: SupabaseAuthRepository): RehabilitationRepository
    @Binds @Singleton abstract fun administration(impl: SupabaseAuthRepository): AdministrationRepository
    @Binds @Singleton abstract fun booking(impl: SupabaseAuthRepository): BookingRepository
    @Binds @Singleton abstract fun notifications(impl: SupabaseAuthRepository): NotificationRepository
    @Binds @Singleton abstract fun chat(impl: SupabaseAuthRepository): ChatRepository
    @Binds @Singleton abstract fun sessionVideos(impl: SupabaseAuthRepository): SessionVideoRepository
    @Binds abstract fun videoQueue(impl: com.motivance.data.sync.AppVideoQueue): com.motivance.data.sync.VideoQueueService
    @Binds @Singleton abstract fun colleagues(impl: SupabaseAuthRepository): com.motivance.domain.ColleagueRepository
    @Binds @Singleton abstract fun exerciseDemos(impl: SupabaseAuthRepository): com.motivance.domain.ExerciseDemoRepository
    @Binds abstract fun exerciseDemoCache(impl: com.motivance.feature.exercise.PhoneExerciseDemoCache): com.motivance.feature.exercise.ExerciseDemoCache
    @Binds @Singleton abstract fun demoVideos(impl: SupabaseAuthRepository): com.motivance.domain.DemoVideoRepository
    @Binds @Singleton abstract fun preferences(impl: SupabaseAuthRepository): com.motivance.domain.PreferenceRepository
    @Binds abstract fun guideFigureCache(impl: com.motivance.feature.exercise.PhoneGuideFigureCache): com.motivance.feature.exercise.GuideFigureCache
    @Binds abstract fun voiceLanguageCache(impl: com.motivance.feature.exercise.PhoneVoiceLanguageCache): com.motivance.feature.exercise.VoiceLanguageCache
    @Binds @Singleton abstract fun chatOutbox(impl: RoomChatOutbox): ChatOutbox
    @Binds abstract fun chatLive(impl: LiveChat): ChatLive
    @Binds @Singleton abstract fun chatMedia(impl: ChatMediaFiles): ChatMediaStore
    @Binds @Singleton abstract fun deviceTokens(impl: FirebaseDeviceTokens): DeviceTokens
    @Binds @Singleton abstract fun pushDevices(impl: PushRegistrar): PushDevices
    @Binds @Singleton abstract fun googleAccounts(impl: CredentialManagerAccounts): GoogleAccounts
}
