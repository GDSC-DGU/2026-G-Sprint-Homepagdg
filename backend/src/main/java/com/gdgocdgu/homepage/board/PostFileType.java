package com.gdgocdgu.homepage.board;

import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.Stream;

/** 첨부할 수 있는 파일 형식. 브라우저가 알려 준 형식은 믿지 않고, 파일 이름의 확장자와 본문의 첫 바이트를 함께 본다. */
public enum PostFileType {

    PDF("application/pdf", "255044462d", "pdf"),
    JPG("image/jpeg", "ffd8ff", "jpg", "jpeg"),
    PNG("image/png", "89504e470d0a1a0a", "png");

    private final String contentType;
    private final byte[] signature;
    private final List<String> extensions;

    PostFileType(String contentType, String signature, String... extensions) {
        this.contentType = contentType;
        this.signature = HexFormat.of().parseHex(signature);
        this.extensions = List.of(extensions);
    }

    public String contentType() {
        return contentType;
    }

    /** 확장자와 본문이 같은 형식일 때만 그 형식을 준다. */
    static Optional<PostFileType> of(String fileName, byte[] content) {
        String extension = fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        return Stream.of(values())
                .filter(type -> type.extensions.contains(extension) && type.startsWithSignature(content))
                .findFirst();
    }

    private boolean startsWithSignature(byte[] content) {
        if (content.length < signature.length) {
            return false;
        }
        for (int i = 0; i < signature.length; i++) {
            if (content[i] != signature[i]) {
                return false;
            }
        }
        return true;
    }
}
