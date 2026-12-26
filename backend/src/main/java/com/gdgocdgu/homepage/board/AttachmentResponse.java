package com.gdgocdgu.homepage.board;

/** 첨부파일 하나 (API-BRD-009 응답과 글의 attachments). */
public record AttachmentResponse(String fileId, String fileName, long size) {

    static AttachmentResponse of(PostFile file) {
        return new AttachmentResponse(file.fileId(), file.fileName(), file.size());
    }
}
