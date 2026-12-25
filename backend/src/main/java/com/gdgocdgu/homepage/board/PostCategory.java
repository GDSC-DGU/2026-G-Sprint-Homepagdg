package com.gdgocdgu.homepage.board;

import java.util.EnumSet;
import java.util.Set;

/** 게시글 분류. 게시판마다 쓸 수 있는 분류가 다르고, 공지 · 세션 · 행사는 운영진만 쓴다. */
public enum PostCategory {
    PROJECT(Board.TEAMS),
    STUDY(Board.TEAMS),
    /** 소모임 */
    GROUP(Board.TEAMS),
    /** 공모전 */
    CONTEST(Board.TEAMS),
    NOTICE(Board.COMMUNITY),
    SESSION(Board.COMMUNITY),
    EVENT(Board.COMMUNITY),
    /** 정보 공유 */
    INFO(Board.COMMUNITY),
    ETC(Board.TEAMS, Board.COMMUNITY);

    private final Set<Board> boards;

    PostCategory(Board first, Board... rest) {
        this.boards = EnumSet.of(first, rest);
    }

    public boolean belongsTo(Board board) {
        return boards.contains(board);
    }

    public boolean adminOnly() {
        return this == NOTICE || this == SESSION || this == EVENT;
    }
}
