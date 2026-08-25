import { useState, useMemo } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";
import { MethodBadge } from "./MethodBadge";
import { useRequestsStore } from "../stores/requestsStore";
import { useProjectStore } from "../stores/projectStore";
import { categoriesApi } from "../services/categoriesApi";
import { toast } from "../stores/toastStore";
import type { Category, CategoryStats, HttpMethod, RequestDefinition } from "../models/request";

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  onRunCategory?: (categoryId: string) => void;
  onGenerateCategoryTests?: (categoryId: string) => void;
}

const UNASSIGNED_ID = "__unassigned__";

export function CategoryManagerModal({
  open,
  onClose,
  onRunCategory,
  onGenerateCategoryTests
}: CategoryManagerModalProps) {
  const activeSlug = useProjectStore((s) => s.activeSlug);
  const categories = useRequestsStore((s) => s.categories);
  const requests = useRequestsStore((s) => s.requests);
  const categoryStats = useRequestsStore((s) => s.categoryStats);
  const createCategory = useRequestsStore((s) => s.createCategory);
  const updateCategory = useRequestsStore((s) => s.updateCategory);
  const deleteCategory = useRequestsStore((s) => s.deleteCategory);
  const duplicateCategory = useRequestsStore((s) => s.duplicateCategory);
  const reorderCategories = useRequestsStore((s) => s.reorderCategories);
  const assignCategoryRequests = useRequestsStore((s) => s.assignCategoryRequests);

  // Selected item in manager: a category ID, UNASSIGNED_ID, or null
  const [selectedCatId, setSelectedCatId] = useState<string | null>(null);

  // Active right pane tab: "assigned" | "add_requests" | "edit_details"
  const [activeTab, setActiveTab] = useState<"assigned" | "add_requests" | "edit_details">("assigned");

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newParentId, setNewParentId] = useState<string | null>(null);

  // Edit category details state
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editParentId, setEditParentId] = useState<string | null>(null);

  // Search queries
  const [treeSearch, setTreeSearch] = useState("");
  const [assignedReqSearch, setAssignedReqSearch] = useState("");
  const [availableReqSearch, setAvailableReqSearch] = useState("");

  // Checkbox selections for batch moving/assigning
  const [selectedAssignedIds, setSelectedAssignedIds] = useState<Set<string>>(new Set());
  const [targetMoveCatId, setTargetMoveCatId] = useState<string | null>(null);

  const [selectedAvailableIds, setSelectedAvailableIds] = useState<Set<string>>(new Set());
  const [availableFilterOrigin, setAvailableFilterOrigin] = useState<string>("all");

  // Collapsed hierarchy tree state
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(new Set());

  // Category Hierarchy Tree builder
  const { categoryTree, childrenCountMap } = useMemo(() => {
    const rootCategories = categories.filter((c) => !c.parentId);
    const childrenMap = new Map<string, Category[]>();
    const countMap = new Map<string, number>();

    for (const c of categories) {
      if (c.parentId) {
        const existing = childrenMap.get(c.parentId) || [];
        existing.push(c);
        childrenMap.set(c.parentId, existing);
      }
    }

    for (const [pId, kids] of childrenMap.entries()) {
      countMap.set(pId, kids.length);
    }

    const buildNode = (
      cat: Category,
      depth = 0
    ): Array<{ category: Category; depth: number; hasChildren: boolean }> => {
      const children = childrenMap.get(cat.id) || [];
      const result: Array<{ category: Category; depth: number; hasChildren: boolean }> = [
        { category: cat, depth, hasChildren: children.length > 0 }
      ];

      if (!collapsedNodes.has(cat.id)) {
        for (const child of children) {
          result.push(...buildNode(child, depth + 1));
        }
      }
      return result;
    };

    const flatHierarchy: Array<{ category: Category; depth: number; hasChildren: boolean }> = [];
    for (const root of rootCategories) {
      flatHierarchy.push(...buildNode(root, 0));
    }

    // Include orphaned categories if parent was deleted
    const visitedIds = new Set(flatHierarchy.map((h) => h.category.id));
    for (const c of categories) {
      if (!visitedIds.has(c.id)) {
        flatHierarchy.push({ category: c, depth: 0, hasChildren: false });
      }
    }

    return { categoryTree: flatHierarchy, childrenCountMap: countMap };
  }, [categories, collapsedNodes]);

  const filteredTree = useMemo(() => {
    if (!treeSearch.trim()) return categoryTree;
    const query = treeSearch.toLowerCase();
    return categoryTree.filter(
      (node) =>
        node.category.name.toLowerCase().includes(query) ||
        (node.category.description && node.category.description.toLowerCase().includes(query))
    );
  }, [categoryTree, treeSearch]);

  const unassignedRequests = useMemo(() => {
    return requests.filter((r) => !r.categoryId);
  }, [requests]);

  const selectedCategory = useMemo(() => {
    if (!selectedCatId || selectedCatId === UNASSIGNED_ID) return null;
    return categories.find((c) => c.id === selectedCatId) ?? null;
  }, [categories, selectedCatId]);

  const isUnassignedSelected = selectedCatId === UNASSIGNED_ID;

  // Requests in currently selected category
  const requestsInSelectedCategory = useMemo(() => {
    if (isUnassignedSelected) return unassignedRequests;
    if (!selectedCatId) return [];
    return requests.filter((r) => r.categoryId === selectedCatId);
  }, [requests, selectedCatId, isUnassignedSelected, unassignedRequests]);

  const filteredAssignedRequests = useMemo(() => {
    if (!assignedReqSearch.trim()) return requestsInSelectedCategory;
    const q = assignedReqSearch.toLowerCase();
    return requestsInSelectedCategory.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        (r.route && r.route.toLowerCase().includes(q))
    );
  }, [requestsInSelectedCategory, assignedReqSearch]);

  // Available requests that can be added to the selected category
  const availableRequestsToAdd = useMemo(() => {
    if (!selectedCatId || isUnassignedSelected) return [];
    return requests.filter((r) => {
      if (r.categoryId === selectedCatId) return false;
      if (availableFilterOrigin === "unassigned") return !r.categoryId;
      if (availableFilterOrigin !== "all") return r.categoryId === availableFilterOrigin;
      return true;
    });
  }, [requests, selectedCatId, isUnassignedSelected, availableFilterOrigin]);

  const filteredAvailableRequests = useMemo(() => {
    if (!availableReqSearch.trim()) return availableRequestsToAdd;
    const q = availableReqSearch.toLowerCase();
    return availableRequestsToAdd.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        (r.route && r.route.toLowerCase().includes(q))
    );
  }, [availableRequestsToAdd, availableReqSearch]);

  const toggleCollapse = (catId: string) => {
    setCollapsedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const handleSelectCategory = (catId: string | null) => {
    setSelectedCatId(catId);
    setSelectedAssignedIds(new Set());
    setSelectedAvailableIds(new Set());
    setActiveTab("assigned");
    if (catId && catId !== UNASSIGNED_ID) {
      const cat = categories.find((c) => c.id === catId);
      if (cat) {
        setEditName(cat.name);
        setEditDescription(cat.description || "");
        setEditParentId(cat.parentId || null);
      }
    }
  };

  const handleStartCreate = (defaultParentId: string | null = null) => {
    setNewName("");
    setNewDescription("");
    setNewParentId(defaultParentId);
    setShowCreateForm(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !activeSlug) return;
    try {
      const created = await createCategory({
        name: newName.trim(),
        description: newDescription.trim(),
        parentId: newParentId
      });
      toast.success(`Category "${created.name}" created successfully.`);
      setShowCreateForm(false);
      handleSelectCategory(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create category");
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatId || !editName.trim() || isUnassignedSelected) return;
    try {
      await updateCategory(selectedCatId, {
        name: editName.trim(),
        description: editDescription.trim(),
        parentId: editParentId
      });
      toast.success("Category details updated.");
      setActiveTab("assigned");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category");
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (
      !confirm(
        `Are you sure you want to delete category "${cat.name}"?\n\nRequests in this category will become unassigned, and subcategories will be reparented.`
      )
    ) {
      return;
    }
    try {
      await deleteCategory(cat.id);
      toast.success(`Category "${cat.name}" deleted.`);
      if (selectedCatId === cat.id) {
        setSelectedCatId(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category");
    }
  };

  const handleDuplicateCategory = async (cat: Category) => {
    try {
      await duplicateCategory(cat.id, { includeRequests: true });
      toast.success(`Duplicated category "${cat.name}" and its requests.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to duplicate category");
    }
  };

  const handleMoveUp = async (index: number) => {
    if (index <= 0) return;
    const current = filteredTree[index]?.category;
    const prev = filteredTree[index - 1]?.category;
    if (!current || !prev) return;
    const ids = categories.map((c) => c.id);
    const currIdx = ids.indexOf(current.id);
    const prevIdx = ids.indexOf(prev.id);
    if (currIdx === -1 || prevIdx === -1) return;
    const temp = ids[prevIdx];
    ids[prevIdx] = ids[currIdx];
    ids[currIdx] = temp;
    await reorderCategories(ids);
  };

  const handleMoveDown = async (index: number) => {
    if (index >= filteredTree.length - 1) return;
    const current = filteredTree[index]?.category;
    const next = filteredTree[index + 1]?.category;
    if (!current || !next) return;
    const ids = categories.map((c) => c.id);
    const currIdx = ids.indexOf(current.id);
    const nextIdx = ids.indexOf(next.id);
    if (currIdx === -1 || nextIdx === -1) return;
    const temp = ids[nextIdx];
    ids[nextIdx] = ids[currIdx];
    ids[currIdx] = temp;
    await reorderCategories(ids);
  };

  // Bulk move selected assigned requests to another category or unassigned
  const handleBulkMoveAssigned = async () => {
    if (selectedAssignedIds.size === 0 || !activeSlug) return;
    try {
      await assignCategoryRequests(targetMoveCatId, Array.from(selectedAssignedIds));
      toast.success(
        `Moved ${selectedAssignedIds.size} request(s) to ${
          targetMoveCatId ? categories.find((c) => c.id === targetMoveCatId)?.name || "category" : "Unassigned"
        }.`
      );
      setSelectedAssignedIds(new Set());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to move requests");
    }
  };

  // Single request unassign or move
  const handleUnassignSingleRequest = async (requestId: string) => {
    try {
      await assignCategoryRequests(null, [requestId]);
      toast.success("Request unassigned from category.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unassign request");
    }
  };

  // Bulk assign selected available requests INTO the current selected category
  const handleBulkAssignAvailable = async () => {
    if (selectedAvailableIds.size === 0 || !selectedCatId || isUnassignedSelected || !activeSlug) return;
    try {
      await assignCategoryRequests(selectedCatId, Array.from(selectedAvailableIds));
      toast.success(
        `Added ${selectedAvailableIds.size} request(s) to "${selectedCategory?.name || "category"}".`
      );
      setSelectedAvailableIds(new Set());
      setActiveTab("assigned");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign requests");
    }
  };

  const handleExportCategory = async (cat: Category) => {
    if (!activeSlug) return;
    try {
      const data = await categoriesApi.exportCategory(activeSlug, cat.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `category-${cat.name.toLowerCase().replace(/\s+/g, "-")}-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported category "${cat.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export category");
    }
  };

  const stats = selectedCategory ? (categoryStats[selectedCategory.id] as CategoryStats | undefined) : undefined;

  return (
    <Modal
      open={open}
      title="📁 Category & Hierarchy Manager"
      onClose={onClose}
      maxWidthClass="max-w-5xl"
      footer={
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5 font-medium">
              <span className="inline-block h-2 w-2 rounded-full bg-veyra-500" />
              {categories.length} {categories.length === 1 ? "Category" : "Categories"}
            </span>
            <span>&bull;</span>
            <span>{requests.length} Requests total</span>
            <span>&bull;</span>
            <span className={unassignedRequests.length > 0 ? "text-amber-500 font-semibold" : ""}>
              {unassignedRequests.length} Unassigned
            </span>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 min-h-[520px] max-h-[70vh]">
        {/* ================= LEFT COLUMN: Categories Tree & Hierarchy ================= */}
        <div className="lg:col-span-5 flex flex-col space-y-3 pr-1 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 pb-4 lg:pb-0">
          {/* Action & Search Bar */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                placeholder="Search categories..."
                value={treeSearch}
                onChange={(e) => setTreeSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs placeholder:text-slate-400 focus:border-veyra-500 focus:outline-none focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleStartCreate(null)}
              className="shrink-0 flex items-center gap-1 shadow-sm"
              title="Create a new root category"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Category</span>
            </Button>
          </div>

          {/* New Category Modal / Drawer inside tree */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="rounded-xl border border-veyra-400/80 bg-veyra-50/60 p-3 space-y-2.5 shadow-md dark:border-veyra-600/50 dark:bg-veyra-950/40 animate-fadeIn"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FolderPlusIcon className="h-4 w-4 text-veyra-600 dark:text-veyra-400" />
                  {newParentId ? "Create Subcategory" : "Create Root Category"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs"
                >
                  ✕
                </button>
              </div>

              <input
                type="text"
                placeholder="Category Name (e.g. Auth, Users, Billing)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 font-medium focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                autoFocus
                required
              />

              <input
                type="text"
                placeholder="Optional short description"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Parent Category (Hierarchy):
                </label>
                <select
                  value={newParentId || ""}
                  onChange={(e) => setNewParentId(e.target.value || null)}
                  className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-800 focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">None (Top-level Root Category)</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" variant="secondary" type="button" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
                <Button size="sm" variant="primary" type="submit" disabled={!newName.trim()}>
                  Create Category
                </Button>
              </div>
            </form>
          )}

          {/* Hierarchy List & Unassigned Section */}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {/* Virtual Node: Unassigned Requests */}
            <div
              onClick={() => handleSelectCategory(UNASSIGNED_ID)}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition-all cursor-pointer ${
                isUnassignedSelected
                  ? "border-amber-500 bg-amber-50/70 shadow-sm dark:border-amber-500/60 dark:bg-amber-950/30 font-medium"
                  : "border-dashed border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/40 dark:hover:bg-slate-900"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <InboxIcon className="h-4 w-4 text-amber-500 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  Unassigned Requests
                </span>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {unassignedRequests.length}
              </span>
            </div>

            <div className="my-1 border-t border-slate-200/60 dark:border-slate-800/60" />

            {/* Category Nodes */}
            {filteredTree.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400 dark:border-slate-800">
                {treeSearch ? "No categories matching search." : "No categories yet. Create your first category above!"}
              </div>
            ) : (
              filteredTree.map(({ category: cat, depth, hasChildren }, idx) => {
                const catStat = categoryStats[cat.id] as CategoryStats | undefined;
                const isSelected = selectedCatId === cat.id;
                const isCollapsed = collapsedNodes.has(cat.id);
                const reqCount = requests.filter((r) => r.categoryId === cat.id).length;

                return (
                  <div
                    key={cat.id}
                    onClick={() => handleSelectCategory(cat.id)}
                    style={{ paddingLeft: `${depth * 16 + 10}px` }}
                    className={`group relative flex items-center justify-between rounded-lg border py-2 pr-2 text-xs transition-all cursor-pointer ${
                      isSelected
                        ? "border-veyra-500 bg-veyra-50/80 shadow-sm ring-1 ring-veyra-500/20 dark:border-veyra-500 dark:bg-veyra-950/40 dark:ring-veyra-500/30"
                        : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:bg-slate-900"
                    }`}
                  >
                    {/* Left node info */}
                    <div className="flex min-w-0 items-center gap-1.5 truncate pr-2">
                      {/* Sub-branch or expand indicator */}
                      {hasChildren ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCollapse(cat.id);
                          }}
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        >
                          {isCollapsed ? (
                            <ChevronRightIcon className="h-3 w-3" />
                          ) : (
                            <ChevronDownIcon className="h-3 w-3" />
                          )}
                        </button>
                      ) : depth > 0 ? (
                        <span className="text-slate-300 dark:text-slate-600 font-mono text-[10px] pl-1">↳</span>
                      ) : (
                        <span className="w-2" />
                      )}

                      <span className="text-slate-500 dark:text-slate-400">
                        {isCollapsed ? (
                          <FolderClosedIcon className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <FolderOpenIcon className="h-3.5 w-3.5 text-veyra-500" />
                        )}
                      </span>

                      <div className="truncate">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cat.name}
                        </div>
                        {cat.description && (
                          <div className="text-[10px] text-slate-400 truncate">{cat.description}</div>
                        )}
                      </div>
                    </div>

                    {/* Stats & Quick Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Request count badge */}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        {reqCount} {reqCount === 1 ? "req" : "reqs"}
                      </span>

                      {/* Success rate pill */}
                      {catStat && catStat.successRate !== null && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            catStat.successRate >= 90
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : catStat.successRate >= 70
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                          }`}
                        >
                          {catStat.successRate}%
                        </span>
                      )}

                      {/* Action buttons (always visible on hover or when selected) */}
                      <div
                        className={`flex items-center gap-0.5 transition-opacity ${
                          isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        <button
                          type="button"
                          title="Add sub-category"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartCreate(cat.id);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <PlusIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Move up"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleMoveUp(idx);
                          }}
                          disabled={idx === 0}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-20 dark:hover:bg-slate-800"
                        >
                          <ArrowUpIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Move down"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleMoveDown(idx);
                          }}
                          disabled={idx === filteredTree.length - 1}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-20 dark:hover:bg-slate-800"
                        >
                          <ArrowDownIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate category"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDuplicateCategory(cat);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <CopyIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete category"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteCategory(cat);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <TrashIcon className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* ================= RIGHT COLUMN: Selected Category Workbench ================= */}
        <div className="lg:col-span-7 flex flex-col space-y-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/40 overflow-y-auto custom-scrollbar">
          {isUnassignedSelected ? (
            /* Unassigned Requests Workbench */
            <div className="flex flex-col h-full space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-500 font-bold text-xs">
                      📦
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Unassigned Requests
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    These requests do not belong to any category. Select requests below to organize them into a category.
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {unassignedRequests.length} Requests
                </span>
              </div>

              {/* Bulk move action */}
              {unassignedRequests.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={
                        selectedAssignedIds.size === unassignedRequests.length && unassignedRequests.length > 0
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedAssignedIds(new Set(unassignedRequests.map((r) => r.id)));
                        } else {
                          setSelectedAssignedIds(new Set());
                        }
                      }}
                      className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                    />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {selectedAssignedIds.size} Selected
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500 dark:text-slate-400">Move to:</span>
                    <select
                      value={targetMoveCatId || ""}
                      onChange={(e) => setTargetMoveCatId(e.target.value || null)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="">Choose Category...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleBulkMoveAssigned}
                      disabled={selectedAssignedIds.size === 0 || !targetMoveCatId}
                    >
                      Assign
                    </Button>
                  </div>
                </div>
              )}

              {/* Requests List */}
              <div className="flex-1 overflow-y-auto space-y-1 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950">
                {unassignedRequests.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400">
                    <span className="text-2xl mb-2">🎉</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      All requests are neatly categorized!
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5">
                      No unassigned requests found in this project.
                    </span>
                  </div>
                ) : (
                  unassignedRequests.map((req) => {
                    const isChecked = selectedAssignedIds.has(req.id);
                    return (
                      <div
                        key={req.id}
                        onClick={() => {
                          const next = new Set(selectedAssignedIds);
                          if (isChecked) next.delete(req.id);
                          else next.add(req.id);
                          setSelectedAssignedIds(next);
                        }}
                        className={`flex items-center justify-between rounded-md p-2 text-xs transition-colors cursor-pointer ${
                          isChecked
                            ? "bg-veyra-50 dark:bg-veyra-950/40 border border-veyra-300 dark:border-veyra-700"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900/60 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}} // handled by row onClick
                            className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                          />
                          <MethodBadge method={req.method} className="w-12 shrink-0 justify-center" />
                          <div className="truncate">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {req.name}
                            </span>
                            {req.route && (
                              <span className="ml-2 font-mono text-[11px] text-slate-400 truncate">
                                {req.route}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : selectedCategory ? (
            /* Selected Category Workbench */
            <div className="flex flex-col h-full space-y-3.5">
              {/* Category Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {selectedCategory.name}
                    </h3>
                    {selectedCategory.parentId && (
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        Subcategory of {categories.find((c) => c.id === selectedCategory.parentId)?.name || "Parent"}
                      </span>
                    )}
                  </div>
                  {selectedCategory.description ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {selectedCategory.description}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic mt-0.5">No description set.</p>
                  )}
                </div>

                {/* Header Action Buttons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleExportCategory(selectedCategory)}
                    title="Export category JSON"
                    className="flex items-center gap-1 text-xs"
                  >
                    <DownloadIcon className="h-3.5 w-3.5" />
                    <span>Export</span>
                  </Button>

                  {onGenerateCategoryTests && requestsInSelectedCategory.length > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        onGenerateCategoryTests(selectedCategory.id);
                        onClose();
                      }}
                      title="AI / Smart generate tests for all requests in category"
                      className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"
                    >
                      <SparklesIcon className="h-3.5 w-3.5" />
                      <span>Smart Tests</span>
                    </Button>
                  )}

                  {onRunCategory && requestsInSelectedCategory.length > 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        onRunCategory(selectedCategory.id);
                        onClose();
                      }}
                      title="Execute all test runs for this category"
                      className="flex items-center gap-1 text-xs"
                    >
                      <PlayIcon className="h-3.5 w-3.5" />
                      <span>Run Category</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Category Metrics Dashboard */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Requests</div>
                  <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">
                    {requestsInSelectedCategory.length}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Tests</div>
                  <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">
                    {stats ? stats.testCount : 0}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Success Rate</div>
                  <div
                    className={`text-sm font-extrabold mt-0.5 ${
                      stats?.successRate !== null && stats?.successRate !== undefined
                        ? stats.successRate >= 90
                          ? "text-emerald-600 dark:text-emerald-400"
                          : stats.successRate >= 70
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-red-600 dark:text-red-400"
                        : "text-slate-400"
                    }`}
                  >
                    {stats?.successRate !== null && stats?.successRate !== undefined
                      ? `${stats.successRate}%`
                      : "N/A"}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Avg Latency</div>
                  <div className="text-sm font-extrabold text-slate-800 dark:text-slate-200 mt-0.5">
                    {stats?.avgResponseTimeMs !== null && stats?.avgResponseTimeMs !== undefined
                      ? `${stats.avgResponseTimeMs} ms`
                      : "N/A"}
                  </div>
                </div>
              </div>

              {/* Tabs Bar */}
              <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("assigned")}
                  className={`pb-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === "assigned"
                      ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <span>Assigned Requests</span>
                  <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {requestsInSelectedCategory.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("add_requests")}
                  className={`pb-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === "add_requests"
                      ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Requests to Category</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("edit_details")}
                  className={`pb-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
                    activeTab === "edit_details"
                      ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                      : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Category Settings</span>
                </button>
              </div>

              {/* TAB 1: Assigned Requests */}
              {activeTab === "assigned" && (
                <div className="flex-1 flex flex-col space-y-2 min-h-0">
                  {/* Search & Bulk Operations */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="search"
                        placeholder="Search assigned requests..."
                        value={assignedReqSearch}
                        onChange={(e) => setAssignedReqSearch(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white py-1 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    {requestsInSelectedCategory.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              selectedAssignedIds.size === requestsInSelectedCategory.length &&
                              requestsInSelectedCategory.length > 0
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedAssignedIds(new Set(requestsInSelectedCategory.map((r) => r.id)));
                              } else {
                                setSelectedAssignedIds(new Set());
                              }
                            }}
                            className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                          />
                          <span>Select all</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Bulk Move / Unassign Actions Bar */}
                  {selectedAssignedIds.size > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-veyra-300 bg-veyra-50/70 p-2 text-xs dark:border-veyra-800 dark:bg-veyra-950/40">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {selectedAssignedIds.size} Selected
                      </span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={targetMoveCatId || ""}
                          onChange={(e) => setTargetMoveCatId(e.target.value || null)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="">Move to: Unassigned</option>
                          {categories
                            .filter((c) => c.id !== selectedCategory.id)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                Move to: {c.name}
                              </option>
                            ))}
                        </select>
                        <Button size="sm" variant="primary" onClick={handleBulkMoveAssigned}>
                          Move
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Requests Rows */}
                  <div className="flex-1 overflow-y-auto space-y-1 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950 min-h-[160px] custom-scrollbar">
                    {filteredAssignedRequests.length === 0 ? (
                      <div className="flex flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
                        {assignedReqSearch ? (
                          "No requests match your filter."
                        ) : (
                          <>
                            <span>No requests in this category yet.</span>
                            <button
                              type="button"
                              onClick={() => setActiveTab("add_requests")}
                              className="mt-2 text-veyra-600 dark:text-veyra-400 font-semibold hover:underline"
                            >
                              + Add requests to this category
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      filteredAssignedRequests.map((req) => {
                        const isChecked = selectedAssignedIds.has(req.id);
                        return (
                          <div
                            key={req.id}
                            className={`flex items-center justify-between rounded-md p-1.5 text-xs transition-colors ${
                              isChecked
                                ? "bg-veyra-50/80 dark:bg-veyra-950/40 border border-veyra-200 dark:border-veyra-800"
                                : "hover:bg-slate-50 dark:hover:bg-slate-900/60 border border-transparent"
                            }`}
                          >
                            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const next = new Set(selectedAssignedIds);
                                  if (e.target.checked) next.add(req.id);
                                  else next.delete(req.id);
                                  setSelectedAssignedIds(next);
                                }}
                                className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                              />
                              <MethodBadge method={req.method} className="w-12 shrink-0 justify-center" />
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {req.name}
                              </span>
                              {req.route && (
                                <span className="font-mono text-[11px] text-slate-400 truncate">
                                  {req.route}
                                </span>
                              )}
                            </label>

                            <button
                              type="button"
                              onClick={() => void handleUnassignSingleRequest(req.id)}
                              title="Remove from category (Unassign)"
                              className="text-slate-400 hover:text-red-500 p-1 text-[11px] font-medium"
                            >
                              Remove
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: Add / Assign Requests into this Category */}
              {activeTab === "add_requests" && (
                <div className="flex-1 flex flex-col space-y-2 min-h-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="search"
                        placeholder="Search candidate requests..."
                        value={availableReqSearch}
                        onChange={(e) => setAvailableReqSearch(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white py-1 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-400">Source:</span>
                      <select
                        value={availableFilterOrigin}
                        onChange={(e) => setAvailableFilterOrigin(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="all">All Other Requests</option>
                        <option value="unassigned">Unassigned Only</option>
                        {categories
                          .filter((c) => c.id !== selectedCategory.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              From: {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Add action bar */}
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <label className="flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          selectedAvailableIds.size === filteredAvailableRequests.length &&
                          filteredAvailableRequests.length > 0
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedAvailableIds(new Set(filteredAvailableRequests.map((r) => r.id)));
                          } else {
                            setSelectedAvailableIds(new Set());
                          }
                        }}
                        className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                      />
                      <span>Select all ({filteredAvailableRequests.length})</span>
                    </label>

                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleBulkAssignAvailable}
                      disabled={selectedAvailableIds.size === 0}
                      className="flex items-center gap-1"
                    >
                      <PlusIcon className="h-3 w-3" />
                      <span>Add Selected to "{selectedCategory.name}"</span>
                    </Button>
                  </div>

                  {/* List of Available Requests */}
                  <div className="flex-1 overflow-y-auto space-y-1 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-950 min-h-[160px] custom-scrollbar">
                    {filteredAvailableRequests.length === 0 ? (
                      <div className="flex flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
                        <span>No candidate requests found with current filter.</span>
                      </div>
                    ) : (
                      filteredAvailableRequests.map((req) => {
                        const isChecked = selectedAvailableIds.has(req.id);
                        const currentCat = req.categoryId ? categories.find((c) => c.id === req.categoryId) : null;

                        return (
                          <label
                            key={req.id}
                            className={`flex items-center justify-between rounded-md p-1.5 text-xs transition-colors cursor-pointer ${
                              isChecked
                                ? "bg-veyra-50/80 dark:bg-veyra-950/40 border border-veyra-200 dark:border-veyra-800"
                                : "hover:bg-slate-50 dark:hover:bg-slate-900/60 border border-transparent"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const next = new Set(selectedAvailableIds);
                                  if (e.target.checked) next.add(req.id);
                                  else next.delete(req.id);
                                  setSelectedAvailableIds(next);
                                }}
                                className="rounded border-slate-300 text-veyra-600 focus:ring-veyra-500"
                              />
                              <MethodBadge method={req.method} className="w-12 shrink-0 justify-center" />
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {req.name}
                              </span>
                              {req.route && (
                                <span className="font-mono text-[11px] text-slate-400 truncate">
                                  {req.route}
                                </span>
                              )}
                            </div>

                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">
                              {currentCat ? `in ${currentCat.name}` : "Unassigned"}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: Category Settings & Hierarchy Editor */}
              {activeTab === "edit_details" && (
                <form onSubmit={handleSaveDetails} className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Edit Category Details & Hierarchy
                  </h4>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Category Name:
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 font-medium focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Description:
                    </label>
                    <textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      rows={2}
                      placeholder="Purpose or context of this category..."
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Parent Category (Nesting):
                    </label>
                    <select
                      value={editParentId || ""}
                      onChange={(e) => setEditParentId(e.target.value || null)}
                      className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-800 focus:border-veyra-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">None (Top-level Root Category)</option>
                      {categories
                        .filter((c) => c.id !== selectedCategory.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      size="sm"
                      variant="danger"
                      type="button"
                      onClick={() => handleDeleteCategory(selectedCategory)}
                    >
                      Delete Category
                    </Button>
                    <Button size="sm" variant="primary" type="submit" disabled={!editName.trim()}>
                      Save Changes
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* No Selection State */
            <div className="flex flex-col items-center justify-center h-full p-8 text-center text-slate-400">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 mb-3">
                <FolderTreeIcon className="h-6 w-6" />
              </div>
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Select a Category or Unassigned Requests
              </h4>
              <p className="text-xs text-slate-400 max-w-xs mt-1">
                Choose a category from the tree on the left to view metrics, assign or move requests, and manage hierarchy.
              </p>
              <Button
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={() => handleStartCreate(null)}
              >
                + Create New Category
              </Button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* Crisp Clean SVG Icons */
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

function PencilIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
      />
    </svg>
  );
}

function TrashIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
      />
    </svg>
  );
}

function CopyIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75"
      />
    </svg>
  );
}

function ArrowUpIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 15.75l7.5-7.5 7.5 7.5" />
    </svg>
  );
}

function ArrowDownIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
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

function DownloadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
      />
    </svg>
  );
}

function SparklesIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
      />
    </svg>
  );
}

function PlayIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z"
      />
    </svg>
  );
}
