package com.gdgocdgu.homepage.common.validation;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;

/**
 * 정수 JSON 숫자만 받는다. 30.5 · "30" · true 같은 값은 변환하지 않고 거절해 400이 되게 한다.
 * 전역 ObjectMapper 설정은 바꾸지 않고, 필요한 필드에만 {@code @JsonDeserialize}로 붙여 쓴다.
 */
public final class StrictIntegerDeserializer extends ValueDeserializer<Integer> {

    @Override
    public Integer deserialize(JsonParser parser, DeserializationContext context) {
        if (parser.currentToken() != JsonToken.VALUE_NUMBER_INT) {
            return (Integer) context.handleUnexpectedToken(Integer.class, parser);
        }
        return parser.getIntValue();
    }
}
