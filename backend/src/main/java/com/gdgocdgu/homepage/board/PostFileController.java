package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.ErrorResponse;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import java.io.IOException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.MultipartFile;

/** 게시글 첨부파일 API. 운영진이 소식에 붙일 파일도 여기로 올린다(운영진도 회원). */
@RestController
@RequestMapping("/api/v1/files")
public class PostFileController {

    private final PostFileService fileService;

    public PostFileController(PostFileService fileService) {
        this.fileService = fileService;
    }

    /**
     * API-BRD-009 첨부파일 업로드.
     * member를 먼저 받는다: 본문은 file을 읽을 때 받기 시작하므로(resolve-lazily) 로그인하지 않은 요청은 파일을 받기 전에 401이다.
     */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<AttachmentResponse> upload(AuthenticatedMember member,
            @RequestParam(required = false) MultipartFile file) throws IOException {
        if (file == null) {
            throw new ApiException(BoardErrorCode.INVALID_FILE);
        }
        return ApiResponse.ok(fileService.upload(file.getOriginalFilename(), file.getBytes(), member));
    }

    /** API-BRD-010 첨부파일 다운로드 주소 발급 (공개) */
    @GetMapping("/{fileId}/download")
    public ApiResponse<FileDownloadResponse> download(@PathVariable String fileId) {
        return ApiResponse.ok(fileService.download(fileId));
    }

    /** 크기 제한을 넘었거나 끊긴 업로드. 크기 제한은 application.yml의 spring.servlet.multipart. */
    @ExceptionHandler(MultipartException.class)
    ResponseEntity<ErrorResponse> handleMultipart(MultipartException e) {
        BoardErrorCode code = BoardErrorCode.INVALID_FILE;
        return ResponseEntity.status(code.status()).body(ErrorResponse.of(code, code.defaultMessage()));
    }
}
