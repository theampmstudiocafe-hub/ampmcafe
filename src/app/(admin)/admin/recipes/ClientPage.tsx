"use client";

import React, { useState, useEffect } from "react";
import {
  ChefHat,
  Search,
  Filter,
  Plus,
  UtensilsCrossed,
  Layers,
  Sparkles,
  PieChart,
  Percent,
  TrendingUp,
  Clock,
  ChevronRight,
  Info,
  X,
  Scale,
  DollarSign,
  Coffee,
  CheckCircle2,
} from "lucide-react";

interface RecipeIngredientItem {
  id: string;
  ingredient_id: string;
  name: string;
  quantity: number;
  unit: string;
  cost_per_unit_inr: number;
  yield_pct: number;
  effective_cost_inr: number;
  is_sub_recipe?: boolean;
}

interface DishRecipe {
  id: string;
  menu_item_id: string;
  dish_name: string;
  category: "food" | "beverage" | "dessert";
  selling_price_inr: number;
  portion_cost_inr: number;
  food_cost_pct: number;
  gross_margin_pct: number;
  yield_servings: number;
  prep_time_minutes: number;
  ingredients: RecipeIngredientItem[];
  preparation_instructions: string;
}

interface SubRecipe {
  id: string;
  name: string;
  batch_yield: number;
  unit: string;
  batch_cost_inr: number;
  cost_per_unit_inr: number;
  shelf_life_days: number;
  used_in_dishes: string[];
  ingredients: {
    ingredient_id: string;
    name: string;
    quantity: number;
    unit: string;
    cost_inr: number;
  }[];
}

export default function AdminRecipesPage() {
  const [activeTab, setActiveTab] = useState<"dishes" | "subrecipes">("dishes");
  const [dishRecipes, setDishRecipes] = useState<DishRecipe[]>([]);
  const [subRecipes, setSubRecipes] = useState<SubRecipe[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedRecipe, setSelectedRecipe] = useState<DishRecipe | null>(null);

  // New Recipe Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDishName, setNewDishName] = useState("");
  const [newCategory, setNewCategory] = useState<"food" | "beverage" | "dessert">("food");
  const [newSellingPrice, setNewSellingPrice] = useState("320");
  const [newPrepInstructions, setNewPrepInstructions] = useState("");
  const [newIngredients, setNewIngredients] = useState<
    { name: string; quantity: string; unit: string; cost_per_unit_inr: string; yield_pct: string }[]
  >([
    { name: "Organic Ingredient A", quantity: "100", unit: "g", cost_per_unit_inr: "0.5", yield_pct: "100" },
    { name: "Organic Ingredient B", quantity: "50", unit: "g", cost_per_unit_inr: "0.8", yield_pct: "90" },
  ]);

  const fetchRecipes = () => {
    setLoading(true);
    fetch("/api/admin/recipes")
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setDishRecipes(res.dish_recipes);
          setSubRecipes(res.sub_recipes);
          setMetrics(res.metrics);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRecipes();
  }, []);

  const handleAddIngredientRow = () => {
    setNewIngredients([
      ...newIngredients,
      { name: "", quantity: "50", unit: "g", cost_per_unit_inr: "0.5", yield_pct: "100" },
    ]);
  };

  const handleCreateRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      dish_name: newDishName,
      category: newCategory,
      selling_price_inr: Number(newSellingPrice),
      preparation_instructions: newPrepInstructions,
      ingredients: newIngredients.map((ing) => ({
        name: ing.name,
        quantity: Number(ing.quantity),
        unit: ing.unit,
        cost_per_unit_inr: Number(ing.cost_per_unit_inr),
        yield_pct: Number(ing.yield_pct),
      })),
    };

    try {
      const res = await fetch("/api/admin/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setShowCreateModal(false);
        fetchRecipes();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredDishes = dishRecipes.filter((dish) => {
    const matchesSearch = dish.dish_name.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter === "all" || dish.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-text text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <ChefHat className="w-3.5 h-3.5 text-accent" />
            Kitchen Recipes & Culinary BOM
          </div>
          <h1 className="text-3xl font-heading text-text">
            Recipes, Sub-Recipes & Food Cost
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Bill of materials (BOM), ingredient prep yield percentages, portion cost calculations, and menu margin analysis.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
          >
            <Plus className="w-4 h-4" />
            Create Recipe BOM
          </button>
        </div>
      </div>

      {/* Metrics Banner */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-brand-lg bg-surface border border-border shadow-brand-xs text-xs">
            <span className="text-[10px] text-muted font-mono uppercase block">Active Dish BOMs</span>
            <span className="text-lg font-heading font-medium text-text">
              {metrics.total_recipes} Dishes
            </span>
          </div>
          <div className="p-4 rounded-brand-lg bg-surface border border-border shadow-brand-xs text-xs">
            <span className="text-[10px] text-muted font-mono uppercase block">Kitchen Sub-Recipes</span>
            <span className="text-lg font-heading font-medium text-text">
              {metrics.total_sub_recipes} Batches
            </span>
          </div>
          <div className="p-4 rounded-brand-lg bg-surface border border-border shadow-brand-xs text-xs">
            <span className="text-[10px] text-muted font-mono uppercase block">Average Food Cost</span>
            <span className="text-lg font-mono font-semibold text-text">
              {metrics.average_food_cost_pct}%
            </span>
          </div>
          <div className="p-4 rounded-brand-lg bg-surface border border-border shadow-brand-xs text-xs">
            <span className="text-[10px] text-muted font-mono uppercase block">Average Gross Margin</span>
            <span className="text-lg font-mono font-semibold text-success">
              {metrics.average_margin_pct}%
            </span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-border gap-6">
        <button
          onClick={() => setActiveTab("dishes")}
          className={`pb-3 text-xs font-medium transition-all relative ${
            activeTab === "dishes"
              ? "text-text font-semibold border-b-2 border-primary"
              : "text-muted hover:text-text"
          }`}
        >
          Menu Dish Recipes ({dishRecipes.length})
        </button>
        <button
          onClick={() => setActiveTab("subrecipes")}
          className={`pb-3 text-xs font-medium transition-all relative ${
            activeTab === "subrecipes"
              ? "text-text font-semibold border-b-2 border-primary"
              : "text-muted hover:text-text"
          }`}
        >
          Kitchen Prep Sub-Recipes ({subRecipes.length})
        </button>
      </div>

      {/* TAB 1: MENU DISH RECIPES */}
      {activeTab === "dishes" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search recipe dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-brand-md text-xs text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
              {["all", "food", "beverage", "dessert"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setCategoryFilter(tab)}
                  className={`px-3 py-1.5 rounded-brand-sm text-xs capitalize font-medium whitespace-nowrap transition-colors ${
                    categoryFilter === tab
                      ? "bg-surface-dark text-primary-foreground"
                      : "bg-background text-muted hover:bg-surface-muted"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDishes.map((dish) => (
              <div
                key={dish.id}
                onClick={() => setSelectedRecipe(dish)}
                className="p-5 rounded-brand-lg bg-surface border border-border hover:border-primary hover:shadow-brand-md transition-all cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <h3 className="text-base font-heading font-medium text-text">
                        {dish.dish_name}
                      </h3>
                      <p className="text-[11px] text-muted font-mono capitalize">
                        {dish.category} • Prep: {dish.prep_time_minutes}m
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-brand-xs text-[10px] font-medium border ${
                        dish.food_cost_pct <= 30
                          ? "bg-success-soft text-success border-success/30"
                          : "bg-accent-soft text-accent border-accent/30"
                      }`}
                    >
                      {dish.gross_margin_pct}% Margin
                    </span>
                  </div>

                  <div className="space-y-1.5 py-3 border-t border-b border-border-subtle text-xs">
                    <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                      Ingredients BOM ({dish.ingredients.length})
                    </div>
                    {dish.ingredients.slice(0, 3).map((ing) => (
                      <div key={ing.id} className="flex justify-between items-center text-[11px] text-muted">
                        <span className="truncate max-w-[180px]">
                          {ing.name} {ing.is_sub_recipe && <span className="text-accent font-medium">(Sub)</span>}
                        </span>
                        <span className="font-mono text-muted">
                          {ing.quantity} {ing.unit}
                        </span>
                      </div>
                    ))}
                    {dish.ingredients.length > 3 && (
                      <div className="text-[10px] text-muted italic">
                        +{dish.ingredients.length - 3} additional components...
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-muted block text-[10px]">Selling Price</span>
                    <span className="font-semibold text-text">
                      ₹{dish.selling_price_inr}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-muted block text-[10px]">Portion Cost (BOM)</span>
                    <span className="font-mono font-medium text-text">
                      ₹{dish.portion_cost_inr.toFixed(2)} ({dish.food_cost_pct}%)
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SUB-RECIPES */}
      {activeTab === "subrecipes" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {subRecipes.map((sub) => (
            <div
              key={sub.id}
              className="p-5 rounded-brand-lg bg-surface border border-border shadow-brand-xs space-y-4"
            >
              <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
                <div>
                  <span className="text-[10px] font-mono uppercase text-accent font-medium">
                    Prep Sub-Recipe Batch
                  </span>
                  <h3 className="text-base font-heading font-medium text-text">
                    {sub.name}
                  </h3>
                  <p className="text-xs text-muted">
                    Yield: {sub.batch_yield} {sub.unit} • Shelf life: {sub.shelf_life_days} days
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-muted block text-[10px]">Cost / Unit</span>
                  <span className="font-mono font-semibold text-text text-xs">
                    ₹{sub.cost_per_unit_inr.toFixed(2)}/{sub.unit}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-muted">
                <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                  Batch Components (Total: ₹{sub.batch_cost_inr})
                </div>
                {sub.ingredients.map((ing) => (
                  <div key={ing.ingredient_id} className="flex justify-between items-center text-[11px]">
                    <span>{ing.name}</span>
                    <span className="font-mono text-muted">
                      {ing.quantity} {ing.unit} (₹{ing.cost_inr})
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-border-subtle text-xs flex items-center justify-between">
                <span className="text-muted text-[11px]">Used in parent dishes:</span>
                <span className="font-medium text-text">
                  {sub.used_in_dishes.join(", ")}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DISH BOM DETAIL DRAWER */}
      {selectedRecipe && (
        <div className="fixed inset-0 bg-surface-dark/40 backdrop-blur-sm z-drawer flex justify-end">
          <div className="w-full max-w-lg bg-surface h-full shadow-brand-lg p-6 overflow-y-auto space-y-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between pb-4 border-b border-border">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    Dish Recipe Bill of Materials
                  </span>
                  <h2 className="text-xl font-heading font-medium text-text">
                    {selectedRecipe.dish_name}
                  </h2>
                  <p className="text-xs text-muted capitalize">
                    {selectedRecipe.category} • Prep time: {selectedRecipe.prep_time_minutes} mins
                  </p>
                </div>
                <button
                  onClick={() => setSelectedRecipe(null)}
                  className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-background"
                >
                  ✕
                </button>
              </div>

              {/* Economic Overview */}
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-brand-md bg-background border border-border-subtle">
                  <span className="text-muted block text-[10px]">Selling Price</span>
                  <span className="font-semibold text-text">₹{selectedRecipe.selling_price_inr}</span>
                </div>
                <div className="p-3 rounded-brand-md bg-background border border-border-subtle">
                  <span className="text-muted block text-[10px]">Portion Cost</span>
                  <span className="font-semibold text-text">₹{selectedRecipe.portion_cost_inr.toFixed(2)}</span>
                </div>
                <div className="p-3 rounded-brand-md bg-background border border-border-subtle">
                  <span className="text-muted block text-[10px]">Gross Margin</span>
                  <span className="font-semibold text-success">{selectedRecipe.gross_margin_pct}%</span>
                </div>
              </div>

              {/* Ingredients Table */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Ingredient Breakdown & Yield
                </h4>
                <div className="border border-border rounded-brand-md overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-background border-b border-border text-muted text-[10px] font-mono uppercase">
                      <tr>
                        <th className="p-2.5">Component</th>
                        <th className="p-2.5">Portion</th>
                        <th className="p-2.5">Yield %</th>
                        <th className="p-2.5 text-right">Cost (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {selectedRecipe.ingredients.map((ing) => (
                        <tr key={ing.id} className="hover:bg-background/50">
                          <td className="p-2.5">
                            <span className="font-medium text-text">{ing.name}</span>
                            {ing.is_sub_recipe && (
                              <span className="block text-[10px] text-accent font-medium">
                                Sub-Recipe
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 font-mono text-muted">
                            {ing.quantity} {ing.unit}
                          </td>
                          <td className="p-2.5 font-mono text-muted">
                            {ing.yield_pct}%
                          </td>
                          <td className="p-2.5 font-mono font-medium text-right text-text">
                            ₹{ing.effective_cost_inr.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Instructions */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Kitchen Preparation Standard
                </h4>
                <p className="p-3.5 rounded-brand-md bg-background border border-border-subtle text-xs text-text leading-relaxed">
                  {selectedRecipe.preparation_instructions}
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedRecipe(null)}
              className="w-full py-2.5 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors"
            >
              Close Recipe BOM
            </button>
          </div>
        </div>
      )}

      {/* CREATE RECIPE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-surface-dark/40 backdrop-blur-sm z-modal flex items-center justify-center p-4">
          <div className="bg-surface rounded-brand-xl max-w-xl w-full p-6 shadow-brand-lg space-y-4 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-heading font-medium text-text">
                  Build New Dish Recipe (BOM)
                </h3>
                <p className="text-xs text-muted">Define portion ingredients, prep yield % and compute food cost</p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-background"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRecipe} className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-muted mb-1 font-medium">Dish Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Raw Cacao & Avocado Silk Mousse"
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1 font-medium">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e: any) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  >
                    <option value="food">Food</option>
                    <option value="beverage">Beverage</option>
                    <option value="dessert">Dessert</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-muted mb-1 font-medium">Selling Price (₹)</label>
                <input
                  type="number"
                  required
                  value={newSellingPrice}
                  onChange={(e) => setNewSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs font-mono"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-text uppercase tracking-wider text-[11px]">
                    Ingredients & Prep Yield %
                  </span>
                  <button
                    type="button"
                    onClick={handleAddIngredientRow}
                    className="inline-flex items-center gap-1 text-[11px] text-primary font-medium hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Add Ingredient
                  </button>
                </div>

                {newIngredients.map((ing, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center p-2 rounded-brand-sm bg-background border border-border">
                    <input
                      type="text"
                      placeholder="Ingredient name"
                      value={ing.name}
                      onChange={(e) => {
                        const copy = [...newIngredients];
                        copy[idx].name = e.target.value;
                        setNewIngredients(copy);
                      }}
                      className="col-span-2 px-2 py-1 bg-surface border border-border rounded-brand-xs text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      value={ing.quantity}
                      onChange={(e) => {
                        const copy = [...newIngredients];
                        copy[idx].quantity = e.target.value;
                        setNewIngredients(copy);
                      }}
                      className="px-2 py-1 bg-surface border border-border rounded-brand-xs text-xs font-mono"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="₹/unit"
                      value={ing.cost_per_unit_inr}
                      onChange={(e) => {
                        const copy = [...newIngredients];
                        copy[idx].cost_per_unit_inr = e.target.value;
                        setNewIngredients(copy);
                      }}
                      className="px-2 py-1 bg-surface border border-border rounded-brand-xs text-xs font-mono"
                    />
                    <input
                      type="number"
                      placeholder="Yield %"
                      value={ing.yield_pct}
                      onChange={(e) => {
                        const copy = [...newIngredients];
                        copy[idx].yield_pct = e.target.value;
                        setNewIngredients(copy);
                      }}
                      className="px-2 py-1 bg-surface border border-border rounded-brand-xs text-xs font-mono"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-muted mb-1">Preparation Instructions</label>
                <textarea
                  rows={2}
                  value={newPrepInstructions}
                  onChange={(e) => setNewPrepInstructions(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-background"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
                >
                  Save Recipe BOM
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
