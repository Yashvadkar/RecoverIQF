import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import App from "../App";
import { ApiRequestError } from "../services/api";

const mockAuth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
}));

const mockCasesSvc = vi.hoisted(() => ({
  getRecoveryCases: vi.fn(),
  getCaseFollowUps: vi.fn(),
  getRecoveryCaseDetail: vi.fn(),
  getBorrowerInteractions: vi.fn(),
  logBorrowerInteraction: vi.fn(),
  recordContactAttempt: vi.fn(),
  addCaseNote: vi.fn(),
  scheduleFollowUp: vi.fn(),
  completeFollowUp: vi.fn(),
}));

const mockAssistSvc = vi.hoisted(() => ({
  getBorrowerPortalCases: vi.fn(),
  getBorrowerAssistanceRequests: vi.fn(),
  getBorrowerAssistanceRequest: vi.fn(),
  createBorrowerAssistanceRequest: vi.fn(),
  getCaseAssistanceRequests: vi.fn(),
  addStaffAssistanceRequestUpdate: vi.fn(),
}));

const mockDashSvc = vi.hoisted(() => ({
  getDashboardSummary: vi.fn(),
}));

vi.mock("../lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: mockAuth.onAuthStateChange } },
}));
vi.mock("../services/auth", () => ({
  getSession: mockAuth.getSession,
  signIn: mockAuth.signIn,
  signOut: mockAuth.signOut,
}));
vi.mock("../services/recoveryCases", () => mockCasesSvc);
vi.mock("../services/assistanceRequests", () => mockAssistSvc);
vi.mock("../services/dashboard", () => mockDashSvc);

function sessionWithRole(role: string, email = "staff@recoveriq.test") {
  return { user: { email, app_metadata: { role }, user_metadata: {} } };
}

describe("RecoverIQ Phase 1-5 Workspaces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCasesSvc.getCaseFollowUps.mockResolvedValue({ success: true, data: { followUps: [] } });
    mockCasesSvc.getBorrowerInteractions.mockResolvedValue({ success: true, data: { interactions: [] } });
    mockAssistSvc.getCaseAssistanceRequests.mockResolvedValue({ success: true, data: { case: { id: "c1", case_ref: "RC-101" }, requests: [] } });
  });

  afterEach(() => {
    cleanup();
  });

  it("redirects unauthenticated users to /login", async () => {
    mockAuth.getSession.mockResolvedValue(null);
    render(
      <MemoryRouter initialEntries={["/agent"]}>
        <App />
      </MemoryRouter>
    );
    expect(await screen.findByText(/Recovery Operations & Borrower Self-Service/i)).toBeInTheDocument();
  });

  it("blocks wrong-role access with explicit Access Denied boundary", async () => {
    mockAuth.getSession.mockResolvedValue(sessionWithRole("AGENT", "agent@recoveriq.test"));
    mockCasesSvc.getRecoveryCases.mockResolvedValue({
      success: true,
      data: { cases: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    });

    render(
      <MemoryRouter initialEntries={["/staff/manager"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Workspace not permitted for your role/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Go to my workspace/i })).toBeInTheDocument();
  });

  it("renders Agent queue, opens Risk Rationale drawer, and preserves notes on API failure", async () => {
    mockAuth.getSession.mockResolvedValue(sessionWithRole("AGENT", "rahul@recoveriq.test"));
    mockCasesSvc.getRecoveryCases.mockResolvedValue({
      success: true,
      data: {
        cases: [
          {
            id: "case-1",
            case_ref: "RC-2026-001",
            dpd: 62,
            missed_emi_count: 2,
            overdue_amount: 42500,
            currency: "INR",
            status: "OPEN",
            opened_at: "2026-12-01T10:00:00Z",
            updated_at: "2026-12-10T10:00:00Z",
            riskAssessment: {
              riskScore: 78,
              riskLevel: "HIGH",
              assessmentMethod: "RULE_BASED",
              modelVersion: "v1.0",
              assessedAt: "2026-12-10T09:00:00Z",
              factors: [],
              recommendedActions: [],
              recommendedChannels: ["FIELD_VISIT"],
            },
          },
        ],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });
    mockCasesSvc.getRecoveryCaseDetail.mockResolvedValue({
      success: true,
      data: {
        case: { id: "case-1", case_ref: "RC-2026-001", dpd: 62, missed_emi_count: 2, overdue_amount: 42500, status: "OPEN" },
        borrower: { id: "b1", borrower_ref: "BR-99", full_name: "Asha Kulkarni", phone_e164: "+919820000001", email: null, preferred_language: "mr", status: "ACTIVE" },
        loan: { id: "l1", account_ref: "LN-01", account_number_masked: "****1234", product_type: "MSME", currency: "INR", outstanding_principal: 180000 },
        emis: [],
        payments: { orders: [], transactions: [] },
        activity: { callLogs: [], visitLogs: [], notes: [], tasks: [], promises: [], disputes: [], escalations: [], contactAttempts: [] },
        riskAssessment: {
          riskScore: 78,
          riskLevel: "HIGH",
          assessmentMethod: "RULE_BASED",
          modelVersion: "v1.0",
          assessedAt: "2026-12-10T09:00:00Z",
          factors: [{ code: "DPD_BAND", name: "60+ DPD overdue", description: "Two missed installments", contributionPoints: 40, direction: "INCREASES_RISK" }],
          recommendedActions: ["Schedule field visit"],
          recommendedChannels: ["FIELD_VISIT"],
        },
        riskAssessmentWarning: null,
      },
    });
    mockCasesSvc.logBorrowerInteraction.mockRejectedValue(new Error("Quiet hours violation (IST)"));

    render(
      <MemoryRouter initialEntries={["/agent"]}>
        <App />
      </MemoryRouter>
    );

    const openButtons = await screen.findAllByRole("button", { name: /Open case|Review/i });
    fireEvent.click(openButtons[0]);

    expect(await screen.findByText(/60\+ DPD overdue/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Timeline & Actions/i }));

    const noteField = screen.getByPlaceholderText(/Summarize what the borrower shared/i) as HTMLTextAreaElement;
    fireEvent.change(noteField, { target: { value: "Borrower asked for callback tomorrow" } });
    fireEvent.click(screen.getByRole("button", { name: /Log interaction/i }));

    expect(await screen.findByText(/Quiet hours violation \(IST\)/i)).toBeInTheDocument();
    expect(noteField.value).toBe("Borrower asked for callback tomorrow");
  });

  it("renders Executive 403 integration notice honestly instead of fake metrics", async () => {
    mockAuth.getSession.mockResolvedValue(sessionWithRole("EXECUTIVE", "anita@recoveriq.test"));
    mockDashSvc.getDashboardSummary.mockRejectedValue(
      new ApiRequestError("You do not have permission to access this resource.", 403, "ROLE_ACCESS_DENIED")
    );

    render(
      <MemoryRouter initialEntries={["/staff/executive"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Backend Role Authorization Notice \(403\)/i)).toBeInTheDocument();
  });

  it("validates and submits Borrower assistance request", async () => {
    mockAuth.getSession.mockResolvedValue(sessionWithRole("BORROWER", "borrower@recoveriq.test"));
    mockAssistSvc.getBorrowerPortalCases.mockResolvedValue({
      success: true,
      data: { cases: [{ case_id: "case-b1", case_ref: "RC-BORR-11" }] },
    });
    mockAssistSvc.getBorrowerAssistanceRequests.mockResolvedValue({
      success: true,
      data: { requests: [] },
    });
    mockAssistSvc.createBorrowerAssistanceRequest.mockResolvedValue({
      success: true,
      data: { request: { id: "req-1" } },
    });

    render(
      <MemoryRouter initialEntries={["/borrower"]}>
        <App />
      </MemoryRouter>
    );

    expect((await screen.findAllByText("RC-BORR-11")).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: /Submit request/i }));
    expect(await screen.findByText(/Enter a concise summary/i)).toBeInTheDocument();
    expect(mockAssistSvc.createBorrowerAssistanceRequest).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Subject/i), { target: { value: "UPI payment confirmation pending" } });
    fireEvent.change(screen.getByLabelText(/Details/i), { target: { value: "Paid via UPI yesterday, receipt UTR 99182736." } });
    fireEvent.click(screen.getByRole("button", { name: /Submit request/i }));

    await waitFor(() => {
      expect(mockAssistSvc.createBorrowerAssistanceRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          caseId: "case-b1",
          title: "UPI payment confirmation pending",
        })
      );
    });
    expect(await screen.findByText(/Your request has been recorded/i)).toBeInTheDocument();
  });
});
