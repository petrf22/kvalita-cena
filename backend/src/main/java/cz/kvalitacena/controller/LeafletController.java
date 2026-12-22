package cz.kvalitacena.controller;

import cz.kvalitacena.db.repo.LeafletPageRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.security.ViewerContext;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.LeafletFileType;
import cz.kvalitacena.service.LeafletService;
import cz.kvalitacena.service.LeafletService.RegisterResult;
import cz.kvalitacena.service.MediaStorage;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;

/**
 * Ruční nahrání letáku a obrázky stránek pro moderátora (docs/letaky.md, „Moderace"). Stránky
 * jsou autorské dílo obchodu — jen moderátor, {@code private, no-store}, nikdy přes /api/media.
 */
@RestController
@RequestMapping("/api/leaflets")
@RequiredArgsConstructor
public class LeafletController {

  private final LeafletService leafletService;
  private final LeafletPageRepository pageRepository;
  private final MediaStorage mediaStorage;
  private final ViewerContextResolver viewerContextResolver;

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<RegisterResult> upload(@RequestPart("file") MultipartFile file,
      @RequestParam(value = "chainId", required = false) Long chainId,
      @RequestParam(value = "country", required = false) String country, Authentication authentication) {
    Long moderatorId = requireModerator(authentication);
    byte[] content;
    try {
      content = file.getBytes();
    } catch (IOException e) {
      throw new UncheckedIOException("Reading leaflet upload failed", e);
    }
    RegisterResult result = leafletService.register(content, file.getOriginalFilename(), null, null, chainId,
        country, moderatorId);
    return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result);
  }

  @GetMapping("/{id}/pages/{pageNo}")
  public ResponseEntity<byte[]> page(@PathVariable Long id, @PathVariable int pageNo, Authentication authentication) {
    requireModerator(authentication);
    return pageRepository.findByLeafletIdAndPageNo(id, pageNo)
        .filter(p -> p.getStorageKey() != null)
        .flatMap(p -> mediaStorage.load(p.getStorageKey(), MediaStorage.Variant.FULL))
        .map(bytes -> ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(LeafletFileType.detect(bytes)
                .map(LeafletFileType::contentType).orElse("application/octet-stream")))
            .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
            .body(bytes))
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  private Long requireModerator(Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    if (!viewer.moderator()) {
      throw new UnauthorizedException(ErrorCode.MODERATION_REQUIRES_ROLE);
    }
    return viewer.userId();
  }
}
