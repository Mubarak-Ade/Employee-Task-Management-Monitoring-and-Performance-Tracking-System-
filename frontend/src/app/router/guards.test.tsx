import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { GuestOnly, RequireAuth, RequirePermission } from "@/app/router/guards";
import { useAuthStore } from "@/stores/auth-store";

function LoginProbe() {
  const location = useLocation();
  const state = location.state as { from?: string } | null;
  return <div>Login page from:{state?.from ?? "none"}</div>;
}

beforeEach(() => {
  useAuthStore.setState({ status: "loading", user: null, permissions: [] });
});

afterEach(() => {
  cleanup();
  useAuthStore.setState({ status: "loading", user: null, permissions: [] });
});

describe("RequireAuth", () => {
  it("shows a loading status while the session is restoring", () => {
    render(
      <MemoryRouter initialEntries={["/private"]}>
        <Routes>
          <Route
            path="/private"
            element={
              <RequireAuth>
                <div>Secret</div>
              </RequireAuth>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Restoring your workspace");
    expect(screen.queryByText("Secret")).not.toBeInTheDocument();
  });

  it("redirects unauthenticated users to login preserving the requested path", () => {
    useAuthStore.setState({ status: "unauthenticated" });
    render(
      <MemoryRouter initialEntries={["/private?tab=details"]}>
        <Routes>
          <Route
            path="/private"
            element={
              <RequireAuth>
                <div>Secret</div>
              </RequireAuth>
            }
          />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Login page from:/private?tab=details")).toBeInTheDocument();
    expect(screen.queryByText("Secret")).not.toBeInTheDocument();
  });

  it("redirects expired sessions to the expired page", () => {
    useAuthStore.setState({ status: "expired" });
    render(
      <MemoryRouter initialEntries={["/private"]}>
        <Routes>
          <Route
            path="/private"
            element={
              <RequireAuth>
                <div>Secret</div>
              </RequireAuth>
            }
          />
          <Route path="/session-expired" element={<div>Session expired page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Session expired page")).toBeInTheDocument();
  });

  it("renders children when authenticated", () => {
    useAuthStore.setState({ status: "authenticated" });
    render(
      <MemoryRouter initialEntries={["/private"]}>
        <Routes>
          <Route
            path="/private"
            element={
              <RequireAuth>
                <div>Secret</div>
              </RequireAuth>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Secret")).toBeInTheDocument();
  });
});

describe("GuestOnly", () => {
  it("renders public pages for unauthenticated users and redirects authenticated users", () => {
    useAuthStore.setState({ status: "unauthenticated" });
    const { unmount } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnly>
                <div>Login form</div>
              </GuestOnly>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Login form")).toBeInTheDocument();
    unmount();

    useAuthStore.setState({ status: "authenticated" });
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnly>
                <div>Login form</div>
              </GuestOnly>
            }
          />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });
});

describe("RequirePermission", () => {
  function renderGuarded(props: { anyOf?: string[]; allOf?: string[] }) {
    return render(
      <MemoryRouter initialEntries={["/secret"]}>
        <Routes>
          <Route
            path="/secret"
            element={
              <RequirePermission {...props}>
                <div>Protected content</div>
              </RequirePermission>
            }
          />
          <Route path="/403" element={<div>Forbidden page</div>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("allows access when any-of matches", () => {
    useAuthStore.setState({
      status: "authenticated",
      permissions: ["tasks:view_assigned"],
    });
    renderGuarded({ anyOf: ["tasks:view_all", "tasks:view_assigned"] });
    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });

  it("requires all-of permissions", () => {
    useAuthStore.setState({
      status: "authenticated",
      permissions: ["tasks:create"],
    });
    const { unmount } = renderGuarded({
      allOf: ["tasks:create", "tasks:assign"],
    });
    expect(screen.getByText("Forbidden page")).toBeInTheDocument();
    unmount();

    useAuthStore.setState({
      status: "authenticated",
      permissions: ["tasks:create", "tasks:assign"],
    });
    renderGuarded({ allOf: ["tasks:create", "tasks:assign"] });
    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });
});
