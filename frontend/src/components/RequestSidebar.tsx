import { useState, useMemo } from "react";
import { MethodBadge } from "./MethodBadge";
import { CategoryManagerModal } from "./CategoryManagerModal";
import { useRequestsStore } from "../stores/requestsStore";
import { toast } from "../stores/toastStore";
import type { Category, RequestDefinition } from "../models/request";

const UNCATEGORIZED = "uncategorized";

export function RequestSidebar() {
  const { requests, categories, selectedRequestId, selectRequest, createRequest, createCategory } =
    useRequestsStore();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [showCategoryManager, setShowCategoryManager] = useState(false);

  const searchTerm = search.trim().toLowerCase();
  const searching = searchTerm.length > 0;
  const matches = searching
    ? requests.filter((req) => req.name.toLowerCase().includes(searchTerm))
    : requests;

  const groups = new Map<string, RequestDefinition[]>();
  groups.set(UNCATEGORIZED, []);
  for (const category of categories) groups.set(category.id, []);
  for (const req of matches) {
    const key = req.categoryId && groups.has(req.categoryId) ? req.categoryId : UNCATEGORIZED;
    groups.get(key)!.push(req);
  }

  // Build hierarchical categories list
  const categoryTree = useMemo(() => {
    const rootCategories = categories.filter((c) => !c.parentId);
    const childrenMap = new Map<string, Category[]>();

    for (const c of categories) {
      if (c.parentId) {
        const existing = childrenMap.get(c.parentId) || [];
        existing.push(c);
        childrenMap.set(c.parentId, existing);
      }
    }

    const buildNode = (cat: Category, depth = 0): Array<{ category: Category; depth: number }> => {
      const result: Array<{ category: Category; depth: number }> = [{ category: cat, depth }];
      const children = childrenMap.get(cat.id) || [];
      for (const child of children) {
        result.push(...buildNode(child, depth + 1));
      }
      return result;
    };

    const flatHierarchy: Array<{ category: Category; depth: number }> = [];
    for (const root of rootCategories) {
      flatHierarchy.push(...buildNode(root, 0));
    }

    // Include orphaned categories if any parent was deleted
    const visitedIds = new Set(flatHierarchy.map((h) => h.category.id));
    for (const c of categories) {
      if (!visitedIds.has(c.id)) {
        flatHierarchy.push({ category: c, depth: 0 });
      }
    }

    return flatHierarchy;
  }, [categories]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleNewRequest = async (categoryId: string | null) => {
    try {
      await createRequest("New Request", "GET", categoryId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create request");
    }
  };

  const handleNewCategory = async () => {
    const name = window.prompt("Category name");
    if (!name?.trim()) return;
    try {
      await createCategory(name.trim());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create category");
    }
  };

  return (
    <div className="flex h-full w-72 shrink-0 flex-col border-r border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/30">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Requests
          </h2>
          <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            {requests.length}
          </span>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleNewCategory}
            title="Create Category"
            aria-label="+ Category"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <FolderPlusIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowCategoryManager(true)}
            title="Manage Categories, Hierarchy & Metrics"
            aria-label="Manage Categories"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <FolderTreeIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleNewRequest(null)}
            title="New Request"
            aria-label="+ Request"
            className="flex h-7 items-center gap-1 rounded-md bg-veyra-600 px-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-veyra-700 active:scale-95"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Request</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      {requests.length > 0 && (
        <div className="border-b border-slate-200/80 px-2.5 py-2 dark:border-slate-800/80">
          <div className="relative flex items-center">
            <SearchIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search requests…"
              aria-label="Search requests"
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-veyra-500"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 flex h-4 w-4 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}

      {/* Request Tree / List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {categoryTree
          .filter(({ category }) => !searching || (groups.get(category.id)?.length ?? 0) > 0)
          .map(({ category, depth }) => (
            <CategoryGroup
              key={category.id}
              category={category}
              depth={depth}
              requests={groups.get(category.id) ?? []}
              collapsed={searching ? false : collapsed.has(category.id)}
              onToggle={() => toggle(category.id)}
              onNewRequest={() => handleNewRequest(category.id)}
              selectedRequestId={selectedRequestId}
              onSelect={selectRequest}
            />
          ))}

        <UncategorizedGroup
          requests={groups.get(UNCATEGORIZED) ?? []}
          collapsed={searching ? false : collapsed.has(UNCATEGORIZED)}
          onToggle={() => toggle(UNCATEGORIZED)}
          selectedRequestId={selectedRequestId}
          onSelect={selectRequest}
        />

        {requests.length === 0 && categories.length === 0 && (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
              <FolderPlusIcon className="h-5 w-5" />
            </div>
            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              No requests yet
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Create your first request to get started
            </p>
            <button
              type="button"
              onClick={() => handleNewRequest(null)}
              className="mt-3 rounded-md bg-veyra-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-veyra-700"
            >
              + Create Request
            </button>
          </div>
        )}

        {searching && matches.length === 0 && requests.length > 0 && (
          <div className="p-4 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No requests match <span className="font-semibold text-slate-700 dark:text-slate-200">"{search.trim()}"</span>
            </p>
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-2 text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
            >
              Clear search
            </button>
          </div>
        )}
      </div>

      <CategoryManagerModal
        open={showCategoryManager}
        onClose={() => setShowCategoryManager(false)}
      />
    </div>
  );
}

interface CategoryGroupProps {
  category: Category;
  depth?: number;
  requests: RequestDefinition[];
  collapsed: boolean;
  onToggle: () => void;
  onNewRequest: () => void;
  selectedRequestId: string | null;
  onSelect: (id: string) => void;
}

function CategoryGroup({
  category,
  depth = 0,
  requests,
  collapsed,
  onToggle,
  onNewRequest,
  selectedRequestId,
  onSelect
}: CategoryGroupProps) {
  return (
    <div className="mb-0.5" style={{ marginLeft: `${depth * 10}px` }}>
      <div className="group flex items-center justify-between rounded-md px-1.5 py-1 text-slate-700 transition-colors hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800/60">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-semibold"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center text-slate-400 transition-transform">
            {collapsed ? (
              <ChevronRightIcon className="h-3 w-3" />
            ) : (
              <ChevronDownIcon className="h-3 w-3" />
            )}
          </span>
          <span className="text-slate-400">
            {collapsed ? (
              <FolderClosedIcon className="h-3.5 w-3.5" />
            ) : (
              <FolderOpenIcon className="h-3.5 w-3.5 text-veyra-500 dark:text-veyra-400" />
            )}
          </span>
          <span className="truncate">{category.name}</span>
          <span className="text-[10px] font-normal text-slate-400">({requests.length})</span>
        </button>
        <button
          type="button"
          onClick={onNewRequest}
          title={`Add request to ${category.name}`}
          aria-label={`Add request to ${category.name}`}
          className="flex h-5 w-5 items-center justify-center rounded text-slate-400 opacity-0 transition-opacity hover:bg-slate-300/60 hover:text-slate-900 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        >
          <PlusIcon className="h-3 w-3" />
        </button>
      </div>
      {!collapsed && (
        <div className="ml-2 border-l border-slate-200/80 pl-1.5 dark:border-slate-800/80 space-y-0.5 mt-0.5">
          {requests.map((req) => (
            <RequestRow key={req.id} request={req} selected={req.id === selectedRequestId} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

function UncategorizedGroup({
  requests,
  collapsed,
  onToggle,
  selectedRequestId,
  onSelect
}: Omit<CategoryGroupProps, "category" | "onNewRequest">) {
  if (requests.length === 0) {
    return null;
  }
  return (
    <div className="mb-0.5">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800/60"
      >
        <span className="flex h-4 w-4 shrink-0 items-center justify-center text-slate-400">
          {collapsed ? (
            <ChevronRightIcon className="h-3 w-3" />
          ) : (
            <ChevronDownIcon className="h-3 w-3" />
          )}
        </span>
        <InboxIcon className="h-3.5 w-3.5 text-slate-400" />
        <span className="truncate">Uncategorized</span>
        <span className="text-[10px] font-normal text-slate-400">({requests.length})</span>
      </button>
      {!collapsed && (
        <div className="ml-2 border-l border-slate-200/80 pl-1.5 dark:border-slate-800/80 space-y-0.5 mt-0.5">
          {requests.map((req) => (
            <RequestRow key={req.id} request={req} selected={req.id === selectedRequestId} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

function RequestRow({
  request,
  selected,
  onSelect
}: {
  request: RequestDefinition;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(request.id)}
      className={`group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-all ${
        selected
          ? "bg-veyra-50 font-medium text-veyra-900 shadow-sm ring-1 ring-veyra-500/20 dark:bg-veyra-500/15 dark:text-veyra-200 dark:ring-veyra-500/30"
          : "text-slate-700 hover:bg-slate-200/50 dark:text-slate-300 dark:hover:bg-slate-800/50"
      }`}
    >
      <MethodBadge method={request.method} className="w-12 shrink-0 justify-center" />
      <span className="truncate font-medium">{request.name || "Untitled request"}</span>
    </button>
  );
}

/* Crisp SVG Icons */
function PlusIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}

function FolderPlusIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 10.5v6m3-3H9m-1.5-6.75h3.879a1.5 1.5 0 0 1 1.06.44l1.122 1.12a1.5 1.5 0 0 0 1.06.44H19.5A2.25 2.25 0 0 1 21.75 10.5v8.25A2.25 2.25 0 0 1 19.5 21H4.5A2.25 2.25 0 0 1 2.25 18.75V6.75A2.25 2.25 0 0 1 4.5 4.5h3z"
      />
    </svg>
  );
}

function FolderTreeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25A2.25 2.25 0 0 1 8.25 10.5H6A2.25 2.25 0 0 1 3.75 8.25V6zm0 9.75A2.25 2.25 0 0 1 6 13.5h2.25A2.25 2.25 0 0 1 10.5 15.75V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25zm9.75-9.75A2.25 2.25 0 0 1 15.75 3.75H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6zm0 9.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25z"
      />
    </svg>
  );
}

function FolderClosedIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44z"
      />
    </svg>
  );
}

function FolderOpenIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 9.776c.112-.017.227-.026.344-.026h15.812c.117 0 .232.009.344.026m-16.5 0a2.25 2.25 0 0 0-1.883 2.542l.857 6a2.25 2.25 0 0 0 2.227 1.932H19.05a2.25 2.25 0 0 0 2.227-1.932l.857-6a2.25 2.25 0 0 0-1.883-2.542m-16.5 0V6A2.25 2.25 0 0 1 6 3.75h3.879a1.5 1.5 0 0 1 1.06.44l1.122 1.12a1.5 1.5 0 0 0 1.06.44H18A2.25 2.25 0 0 1 20.25 8v1.776"
      />
    </svg>
  );
}

function InboxIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z"
      />
    </svg>
  );
}

function ChevronRightIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
    </svg>
  );
}

function ChevronDownIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
    </svg>
  );
}

function SearchIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607z"
      />
    </svg>
  );
}

