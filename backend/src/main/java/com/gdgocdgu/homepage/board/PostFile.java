package com.gdgocdgu.homepage.board;

import java.time.Instant;

/**
 * 글에 첨부하는 파일의 정보 (Firestore postFiles/{fileId}). 파일 본문은 Cloud Storage에 있다. 올린 뒤에는 postId만 바뀐다.
 *
 * @param fileName   올린 사람이 붙인 이름. 화면과 내려받기에 그대로 쓴다
 * @param uploadedBy 올린 회원의 userId
 * @param postId     연결된 글. 아직 글에 저장하지 않았거나 글에서 뺐으면 null
 */
public record PostFile(
        String fileId,
        String fileName,
        PostFileType type,
        long size,
        String uploadedBy,
        String postId,
        Instant createdAt) {

    /** 저장소 안의 경로. 파일 이름은 넣지 않는다(이름에 개인정보가 있을 수 있음). */
    String objectPath() {
        return "posts/" + fileId;
    }

    /** 글에 새로 붙일 수 있는지. 내가 올렸고 아직 어느 글에도 없는 파일만 된다. */
    boolean canBeAttachedBy(String userId) {
        return postId == null && uploadedBy.equals(userId);
    }
}
