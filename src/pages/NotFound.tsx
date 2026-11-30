import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="flex min-h-screen items-center bg-cream px-4">
      <div className="max-w-lg mx-auto">
        <h1 className="mb-3 text-3xl font-bold text-foreground">There's no page at this address</h1>
        <p className="mb-6 text-lg text-muted-foreground">
          The link may be mistyped or out of date. PediBrief lives on a single page.
        </p>
        <a href="/" className="text-lg font-semibold text-primary underline underline-offset-4">
          Go to PediBrief
        </a>
      </div>
    </main>
  );
};

export default NotFound;
