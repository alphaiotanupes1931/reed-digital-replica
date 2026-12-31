import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import HomeOfficeWelcome from "@/pages/HomeOfficeWelcome";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/components/Header", () => ({ default: () => <header>Site navigation</header> }));
vi.mock("@/components/Footer", () => ({ default: () => <footer>Site footer</footer> }));
vi.mock("@/components/PageTransition", () => ({ default: ({ children }) => children }));
vi.mock("@/components/ScrollReveal", () => ({ default: ({ children }) => children }));

let resolveSession: (value: unknown) => void;
let changeSession: (event: string, session: unknown) => void;
const unsubscribe = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  auth.getSession.mockReturnValue(new Promise((resolve) => { resolveSession = resolve; }));
  auth.onAuthStateChange.mockImplementation((callback) => {
    changeSession = callback;
    return { data: { subscription: { unsubscribe } } };
  });
});
afterEach(cleanup);
const open = () => render(<MemoryRouter initialEntries={["/home-office/welcome"]}><Routes>
  <Route path="/home-office/welcome" element={<HomeOfficeWelcome />} />
  <Route path="/home-office" element={<h1>Dashboard destination</h1>} />
</Routes></MemoryRouter>);
const signedIn = { user: { id: "test-user" } };

it("shows only neutral loading until the session resolves", () => {
  open();
  expect(screen.getByRole("status")).toHaveTextContent("Loading Home Office");
  expect(screen.queryByText(/One plan/)).not.toBeInTheDocument();
  expect(screen.queryByText(/free trial/)).not.toBeInTheDocument();
  expect(screen.queryByRole("banner")).not.toBeInTheDocument();
});
it("preserves the signed-out landing, price, trial, signup and login links", async () => {
  open();
  await act(async () => resolveSession({ data: { session: null } }));
  expect(screen.getByRole("heading", { name: /^Home Office$/ })).toBeInTheDocument();
  expect(screen.getByText("$20 / month")).toBeInTheDocument();
  expect(screen.getByText("7-day free trial. Cancel anytime.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Start free trial" })).toHaveAttribute("href", "/home-office/login?mode=signup");
  expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/home-office/login");
});
it("redirects an active session straight to the existing dashboard without sales content", async () => {
  open();
  await act(async () => resolveSession({ data: { session: signedIn } }));
  expect(screen.getByRole("heading", { name: "Dashboard destination" })).toBeInTheDocument();
  expect(screen.queryByText(/free trial/)).not.toBeInTheDocument();
  expect(screen.queryByText(/\$20/)).not.toBeInTheDocument();
  expect(unsubscribe).toHaveBeenCalled();
});
it("does not let an older session read overwrite a newer auth event", async () => {
  open();
  await act(async () => {
    changeSession("SIGNED_IN", signedIn);
    resolveSession({ data: { session: null } });
  });
  expect(screen.getByRole("heading", { name: "Dashboard destination" })).toBeInTheDocument();
  expect(screen.queryByText(/One plan/)).not.toBeInTheDocument();
});
