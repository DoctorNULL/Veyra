import { useEffect } from "react";
import { Link } from "react-router-dom";
import { RequestSidebar } from "../components/RequestSidebar";
import { RequestEditor } from "../components/RequestEditor";
import { useActiveProject } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";

export function RequestsPage() {
  const activeProject = useActiveProject();
  const { requests, selectedRequestId, load, error } = useRequestsStore();

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
    }
  }, [activeProject?.slug, load]);

  if (!activeProject) {
    return <NoActiveProject />;
  }

  const selected = requests.find((r) => r.id === selectedRequestId) ?? null;

  return (
    <div className="-m-4 flex h-[calc(100vh-4.5rem)] sm:-m-6">
      <RequestSidebar />
      <div className="flex-1 overflow-hidden">
        {error ? (
          <p className="p-6 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : selected ? (
          <RequestEditor key={selected.id} request={selected} />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            Select a request, or create a new one to get started.
          </div>
        )}
      </div>
    </div>
  );
}

function NoActiveProject() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
      <p className="font-medium">No project open</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Open a project to define and run API requests.
      </p>
      <Link
        to="/projects"
        className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
      >
        Go to Projects
      </Link>
    </div>
  );
}
