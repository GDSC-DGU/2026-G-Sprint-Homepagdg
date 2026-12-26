package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.MethodParameter;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Enumeration;
import java.util.List;
import java.util.Optional;

@Configuration(proxyBeanMethods = false)
class AccessAuthenticationWebConfig implements WebMvcConfigurer {

    private static final String MEMBER_ATTRIBUTE = AuthenticatedMember.class.getName();

    private final AccessAuthenticationService authenticationService;

    AccessAuthenticationWebConfig(AccessAuthenticationService authenticationService) {
        this.authenticationService = authenticationService;
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(new AuthenticatedMemberResolver());
        resolvers.add(new OptionalMemberResolver());
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new AdminOnlyInterceptor());
    }

    private AuthenticatedMember resolveMember(HttpServletRequest request) {
        // 권한 검사와 컨트롤러 인자에 같은 인증 결과를 사용한다.
        if (request.getAttribute(MEMBER_ATTRIBUTE) instanceof AuthenticatedMember member) {
            return member;
        }

        Enumeration<String> headers = request.getHeaders(HttpHeaders.AUTHORIZATION);
        String authorization = headers != null && headers.hasMoreElements() ? headers.nextElement() : null;
        AuthenticatedMember member = authenticationService.authenticate(
                headers != null && headers.hasMoreElements() ? null : authorization);
        request.setAttribute(MEMBER_ATTRIBUTE, member);
        return member;
    }

    private final class AdminOnlyInterceptor implements HandlerInterceptor {

        @Override
        public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
            if (handler instanceof HandlerMethod method && (method.hasMethodAnnotation(AdminOnly.class)
                    || AnnotatedElementUtils.hasAnnotation(method.getBeanType(), AdminOnly.class))) {
                authenticationService.requireAdmin(resolveMember(request));
            }
            return true;
        }
    }

    private final class AuthenticatedMemberResolver implements HandlerMethodArgumentResolver {

        @Override
        public boolean supportsParameter(MethodParameter parameter) {
            return parameter.getParameterType() == AuthenticatedMember.class;
        }

        @Override
        public AuthenticatedMember resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                                                   NativeWebRequest request, WebDataBinderFactory binderFactory) {
            return resolveMember(request.getNativeRequest(HttpServletRequest.class));
        }
    }

    /**
     * 공개 API용. 토큰이 없거나 만료 · 무효이면 401 대신 빈 값을 준다(로그인하지 않은 사람처럼 읽는다).
     * 인증 설정이 비었거나 DB를 읽지 못한 서버 오류는 숨기지 않는다.
     */
    private final class OptionalMemberResolver implements HandlerMethodArgumentResolver {

        @Override
        public boolean supportsParameter(MethodParameter parameter) {
            return parameter.getParameterType() == Optional.class
                    && parameter.nested().getNestedParameterType() == AuthenticatedMember.class;
        }

        @Override
        public Optional<AuthenticatedMember> resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                                                             NativeWebRequest request, WebDataBinderFactory binderFactory) {
            try {
                return Optional.of(resolveMember(request.getNativeRequest(HttpServletRequest.class)));
            } catch (ApiException e) {
                if (e.getErrorCode() == CommonErrorCode.AUTH_REQUIRED) {
                    return Optional.empty();
                }
                throw e;
            }
        }
    }
}
