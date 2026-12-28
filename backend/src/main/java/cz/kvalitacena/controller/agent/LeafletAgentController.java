package cz.kvalitacena.controller.agent;

import cz.kvalitacena.service.LeafletService;
import cz.kvalitacena.service.LeafletService.ChainInfo;
import cz.kvalitacena.service.LeafletService.LeaseJob;
import cz.kvalitacena.service.LeafletService.PageReading;
import cz.kvalitacena.service.LeafletService.RegisterResult;
import cz.kvalitacena.service.LeafletService.ResultRequest;
import cz.kvalitacena.service.LeafletService.SourceDue;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Agent akčních letáků (tools/letaky/, docs/letaky.md, „Strojové API pro agenta") — jen strojový
 * token s rozsahem {@code LEAFLET_AGENT} (SecurityConfig). Agent nic nezveřejňuje: vrací návrh
 * položek, zboží a oznámení vznikají až schválením moderátora.
 */
@RestController
@RequestMapping("/api/agent/leaflets")
@RequiredArgsConstructor
public class LeafletAgentController {

  private final LeafletService leafletService;

  public record CheckedRequest(String error) {
  }

  public record FailRequest(String error, OffsetDateTime leaseUntil, Boolean resultRejected) {
  }

  public record ReadingRequest(OffsetDateTime leaseUntil, String model, Map<String, Object> data, Boolean replace) {
  }

  @GetMapping("/sources/due")
  public List<SourceDue> sourcesDue() {
    return leafletService.sourcesDue();
  }

  @PostMapping("/sources/{id}/checked")
  public ResponseEntity<Void> sourceChecked(@PathVariable Long id, @RequestBody(required = false) CheckedRequest request) {
    leafletService.sourceChecked(id, request == null ? null : request.error());
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/chains")
  public List<ChainInfo> chains() {
    return leafletService.chains();
  }

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<RegisterResult> register(@RequestPart("file") MultipartFile file,
      @RequestParam(value = "sourceId", required = false) Long sourceId,
      @RequestParam(value = "originalUrl", required = false) String originalUrl) {
    RegisterResult result = leafletService.register(bytes(file), file.getOriginalFilename(), sourceId, originalUrl,
        null, null, null);
    return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result);
  }

  @PostMapping("/lease")
  public List<LeaseJob> lease(@RequestParam(value = "limit", required = false) Integer limit) {
    return leafletService.lease(limit);
  }

  @GetMapping("/{id}/file")
  public ResponseEntity<byte[]> file(@PathVariable Long id) {
    return leafletService.file(id)
        .map(f -> ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(f.contentType()))
            .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
            .body(f.content()))
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  @PostMapping(value = "/{id}/pages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResponseEntity<Void> pages(@PathVariable Long id, @RequestPart("page") List<MultipartFile> pages,
      @RequestParam(value = "leaseUntil", required = false) OffsetDateTime leaseUntil,
      @RequestParam(value = "offset", defaultValue = "0") int offset) {
    List<byte[]> contents = new ArrayList<>();
    for (MultipartFile page : pages) {
      contents.add(bytes(page));
    }
    leafletService.storePages(id, leaseUntil, offset, contents);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/{id}/readings")
  public List<PageReading> readings(@PathVariable Long id,
      @RequestParam(value = "leaseUntil", required = false) OffsetDateTime leaseUntil) {
    return leafletService.readings(id, leaseUntil);
  }

  @PostMapping("/{id}/pages/{pageNo}/reading")
  public ResponseEntity<Void> saveReading(@PathVariable Long id, @PathVariable int pageNo,
      @RequestBody ReadingRequest request) {
    leafletService.saveReading(id, request.leaseUntil(), pageNo, request.model(), request.data(),
        Boolean.TRUE.equals(request.replace()));
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/{id}/result")
  public ResponseEntity<Void> result(@PathVariable Long id, @RequestBody ResultRequest request) {
    leafletService.submitResult(id, request);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/{id}/fail")
  public ResponseEntity<Void> fail(@PathVariable Long id, @RequestBody(required = false) FailRequest request) {
    leafletService.fail(id, request == null ? null : request.error(), request == null ? null : request.leaseUntil(),
        request != null && Boolean.TRUE.equals(request.resultRejected()));
    return ResponseEntity.noContent().build();
  }

  private static byte[] bytes(MultipartFile file) {
    try {
      return file.getBytes();
    } catch (IOException e) {
      throw new UncheckedIOException("Reading leaflet upload failed", e);
    }
  }
}
