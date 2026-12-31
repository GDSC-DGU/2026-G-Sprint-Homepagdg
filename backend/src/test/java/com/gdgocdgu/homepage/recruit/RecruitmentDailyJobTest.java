package com.gdgocdgu.homepage.recruit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 일일 작업을 에뮬레이터의 실제 문서로 확인한다. local 프로필이라 /internal 인증은 꺼져 있다. */
@SpringBootTest
@AutoConfigureMockMvc
class RecruitmentDailyJobTest {

    private static final String PAST = "2000-01-01T00:00:00Z";
    private static final String FUTURE = "2999-01-01T00:00:00Z";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
    }

    @Test
    void 기간에_맞게_상태를_저장하고_다시_불러도_그대로다() throws Exception {
        save(1, "OPEN", false, PAST, "2000-02-01T00:00:00Z");
        save(2, "SCHEDULED", false, PAST, "2000-02-01T00:00:00Z");
        save(3, "SCHEDULED", false, PAST, FUTURE);
        save(4, "SCHEDULED", false, "2998-01-01T00:00:00Z", FUTURE);
        save(5, "CLOSED", true, PAST, FUTURE);
        save(6, "DRAFT", false, PAST, FUTURE);
        Timestamp untouched = doc(5).getUpdateTime();

        run().andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"opened\":1,\"closed\":2}}"));

        assertThat(List.of(1, 2, 3, 4, 5, 6)).extracting(cohort -> doc(cohort).getString("status"))
                .containsExactly("CLOSED", "CLOSED", "OPEN", "SCHEDULED", "CLOSED", "DRAFT");
        assertThat(doc(1).getBoolean("closedManually")).isFalse();
        assertThat(doc(1).getString("updatedBy")).isEqualTo("system");
        assertThat(doc(1).getString("title")).isEqualTo("1기 모집");
        assertThat(doc(1).getLong("publishedFormVersion")).isEqualTo(3);
        assertThat(doc(5).getUpdateTime()).isEqualTo(untouched);

        run().andExpect(content().string("{\"success\":true,\"data\":{\"opened\":0,\"closed\":0}}"));
    }

    @Test
    void 회차가_없으면_0건이다() throws Exception {
        run().andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"opened\":0,\"closed\":0}}"));
    }

    private ResultActions run() throws Exception {
        return mockMvc.perform(post("/internal/jobs/daily"));
    }

    private DocumentSnapshot doc(int cohort) {
        return FirestoreFutures.await(firestore.document("recruitments/rct_" + cohort).get());
    }

    private void save(int cohort, String status, boolean closedManually, String start, String end) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("cohort", cohort);
        doc.put("title", cohort + "기 모집");
        doc.put("status", status);
        doc.put("closedManually", closedManually);
        doc.put("applyStartAt", Timestamp.parseTimestamp(start));
        doc.put("applyEndAt", Timestamp.parseTimestamp(end));
        doc.put("tracks", List.of("BE"));
        doc.put("noticeMarkdown", "안내");
        doc.put("publishedFormVersion", 3);
        FirestoreFutures.await(firestore.document("recruitments/rct_" + cohort).set(doc));
    }
}
