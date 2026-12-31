package com.gdgocdgu.homepage.recruit.applicant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.auth.UserRegistrationService;
import com.gdgocdgu.homepage.auth.UserRegistrationService.RegistrationResult;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationRepository.Candidate;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationResponse.Item;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationResponse.Status;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** 여러 명을 처리하다 일부가 실패하거나 오래 걸리는 경우. */
class MemberRegistrationServiceTest {

    private static final Instant NOW = Instant.parse("2027-03-20T00:00:00Z");
    private static final AuthenticatedMember ACTOR = new AuthenticatedMember("usr_admin", "김운영", "ADMIN");

    private final MemberRegistrationRepository repository = mock();
    private final UserRegistrationService users = mock();
    private final Clock clock = mock();
    private final MemberRegistrationService service =
            new MemberRegistrationService(repository, mock(ApplicantRepository.class), users, clock);

    @BeforeEach
    void 합격자_두_명을_준비한다() {
        when(clock.instant()).thenReturn(NOW);
        when(repository.requireConfirmedCohort("rct_5")).thenReturn(5);
        when(repository.find(eq("rct_5"), anyString())).thenReturn(Optional.of(candidate(true)));
    }

    @Test
    void 한_명이_실패해도_나머지는_계속한다() {
        when(users.register(any(), any())).thenThrow(new IllegalStateException("Firestore"))
                .thenReturn(new RegistrationResult("usr_2", true));

        assertThat(register().items()).extracting(Item::status).containsExactly(Status.FAILED, Status.CREATED);
        verify(repository, times(1)).record(any(), any(), any(), any(), any());
    }

    @Test
    void 결과_기록에_실패해도_만든_회원은_알린다() {
        when(users.register(any(), any())).thenReturn(new RegistrationResult("usr_1", true));
        doThrow(new IllegalStateException()).when(repository).record(any(), any(), any(), any(), any());

        assertThat(register().counts().created()).isEqualTo(2);
    }

    @Test
    void 시간이_지나면_새로_시작하지_않고_다시_요청하게_한다() {
        when(users.register(any(), any())).thenAnswer(call -> {
            when(clock.instant()).thenReturn(NOW.plus(MemberRegistrationService.TIME_BUDGET));
            return new RegistrationResult("usr_1", true);
        });

        assertThat(register().items()).extracting(Item::status).containsExactly(Status.CREATED, Status.FAILED);
        verify(users, times(1)).register(any(), any());
    }

    @Test
    void 처리하는_동안_확정이_해제되면_남은_사람은_등록하지_않는다() {
        when(repository.find("rct_5", "a_2")).thenReturn(Optional.of(candidate(false)));
        when(users.register(any(), any())).thenReturn(new RegistrationResult("usr_1", true));

        assertThat(register().items()).extracting(Item::status).containsExactly(Status.CREATED, Status.FAILED);
    }

    @Test
    void 권한이_없으면_사람마다_실패로_넘기지_않고_멈춘다() {
        when(users.register(any(), any())).thenThrow(new ApiException(CommonErrorCode.FORBIDDEN));

        assertThatThrownBy(this::register).isInstanceOf(ApiException.class);
        verify(users, times(1)).register(any(), any());
    }

    private MemberRegistrationResponse register() {
        return service.register("rct_5",
                new MemberRegistrationRequest(JsonMapper.shared().readTree("[\"a_1\",\"a_2\"]")), ACTOR);
    }

    private static Candidate candidate(boolean confirmed) {
        return new Candidate("홍길동", "2020111111", "hong@dgu.ac.kr", true, confirmed, false, null);
    }
}
