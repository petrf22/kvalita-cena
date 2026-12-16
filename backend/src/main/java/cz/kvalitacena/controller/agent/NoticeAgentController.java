package cz.kvalitacena.controller.agent;

import cz.kvalitacena.service.NoticeAgentService;
import cz.kvalitacena.service.NoticeAgentService.AgentConfig;
import cz.kvalitacena.service.NoticeAgentService.SourceCursor;
import cz.kvalitacena.service.NoticeMatchingService;
import cz.kvalitacena.service.NoticeMatchingService.FindingsRequest;
import cz.kvalitacena.service.NoticeMatchingService.FindingsResponse;
import cz.kvalitacena.service.NoticeAgentService.CandidatesResponse;
import cz.kvalitacena.service.NoticeAgentService.DraftRequest;
import cz.kvalitacena.service.NoticeAgentService.DraftResponse;
import cz.kvalitacena.service.NoticeAgentService.ItemsRequest;
import cz.kvalitacena.service.NoticeAgentService.PendingResponse;
import cz.kvalitacena.service.NoticeAgentService.RecentNotice;
import cz.kvalitacena.service.NoticeAgentService.SeenRequest;
import cz.kvalitacena.service.NoticeAgentService.SeenResponse;
import cz.kvalitacena.service.NoticeAgentService.TriageRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Agent upozornění ke zboží (tools/upozorneni/, docs/upozorneni.md) — jen strojový token
 * s rozsahem {@code NOTICE_AGENT} (SecurityConfig). Nález z ÚŘEDNÍHO zdroje (podle konfigurace
 * serveru: id zdroje a URL na doméně úřadu) se zveřejní a při přesné shodě EAN propojí sám ({@code /findings}); vše ostatní je
 * návrh pro moderátora (docs/upozorneni.md, „Strojové API pro agenta").
 */
@RestController
@RequestMapping("/api/agent/notices")
@RequiredArgsConstructor
public class NoticeAgentController {

  private final NoticeAgentService agentService;
  private final NoticeMatchingService matchingService;

  @GetMapping("/config")
  public AgentConfig config() {
    return agentService.config();
  }

  @GetMapping("/cursors")
  public List<SourceCursor> cursors() {
    return agentService.cursors();
  }

  @PostMapping("/cursors")
  public ResponseEntity<Void> saveCursor(@RequestBody SourceCursor cursor) {
    agentService.saveCursor(cursor);
    return ResponseEntity.noContent().build();
  }

  /** Dávka nálezů — {@code dryRun=true} vše provede a odvolá, vrátí jen, co by se stalo. */
  @PostMapping("/findings")
  public FindingsResponse findings(@RequestBody FindingsRequest request,
      @RequestParam(value = "dryRun", defaultValue = "false") boolean dryRun) {
    return matchingService.recordFindings(request, dryRun);
  }

  @PostMapping("/items/seen")
  public SeenResponse seen(@RequestBody SeenRequest request) {
    return agentService.seen(request);
  }

  @GetMapping("/items/pending")
  public PendingResponse pending(@RequestParam(value = "limit", required = false) Integer limit) {
    return agentService.pending(limit);
  }

  @PostMapping("/items/processed")
  public ResponseEntity<Void> processed(@RequestBody ItemsRequest request) {
    agentService.processed(request);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/items/failed")
  public ResponseEntity<Void> failed(@RequestBody ItemsRequest request) {
    agentService.failed(request);
    return ResponseEntity.noContent().build();
  }

  @PostMapping("/items/triage")
  public ResponseEntity<Void> triage(@RequestBody TriageRequest request) {
    agentService.triage(request);
    return ResponseEntity.noContent().build();
  }

  @GetMapping("/candidates")
  public CandidatesResponse candidates(@RequestParam(value = "ean", required = false) String ean,
      @RequestParam(value = "q", required = false) String query,
      @RequestParam(value = "limit", required = false) Integer limit) {
    return agentService.candidates(ean, query, limit);
  }

  @GetMapping("/recent")
  public List<RecentNotice> recent(@RequestParam(value = "days", required = false) Integer days) {
    return agentService.recent(days);
  }

  @PostMapping("/drafts")
  public ResponseEntity<DraftResponse> draft(@RequestBody DraftRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED).body(agentService.createDraft(request));
  }
}
