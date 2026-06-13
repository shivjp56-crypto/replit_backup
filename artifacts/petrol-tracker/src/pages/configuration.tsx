import { useState } from "react";
import { Plus, Pencil, Trash2, Loader2, Check, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import {
  useListNozzleConfig,
  useCreateNozzleConfig,
  useUpdateNozzleConfig,
  useDeleteNozzleConfig,
  getListNozzleConfigQueryKey,
  NozzleConfigFuelType,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type EditState = {
  id: number;
  pumpName: string;
  fuelType: "petrol" | "diesel";
};

export default function Configuration() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: getListNozzleConfigQueryKey() });

  const { data: nozzles, isLoading } = useListNozzleConfig();

  const createMutation = useCreateNozzleConfig();
  const updateMutation = useUpdateNozzleConfig();
  const deleteMutation = useDeleteNozzleConfig();

  const [editing, setEditing] = useState<EditState | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  // New nozzle form state
  const [newPumpId, setNewPumpId] = useState<string>("");
  const [newPumpName, setNewPumpName] = useState("");
  const [newNozzleId, setNewNozzleId] = useState<string>("");
  const [newFuelType, setNewFuelType] = useState<"petrol" | "diesel">("petrol");

  const handleAdd = async () => {
    const pumpId = parseInt(newPumpId, 10);
    const nozzleId = parseInt(newNozzleId, 10);
    if (!newPumpName.trim() || isNaN(pumpId) || isNaN(nozzleId)) {
      toast({ title: "Missing fields", description: "Fill in all fields before adding.", variant: "destructive" });
      return;
    }
    try {
      await createMutation.mutateAsync({
        data: { pumpId, pumpName: newPumpName.trim(), nozzleId, fuelType: newFuelType, isActive: true },
      });
      invalidate();
      setShowAddForm(false);
      setNewPumpId("");
      setNewPumpName("");
      setNewNozzleId("");
      setNewFuelType("petrol");
      toast({ title: "Nozzle added" });
    } catch {
      toast({ title: "Error", description: "Could not add nozzle.", variant: "destructive" });
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      await updateMutation.mutateAsync({
        id: editing.id,
        data: { pumpName: editing.pumpName, fuelType: editing.fuelType },
      });
      invalidate();
      setEditing(null);
      toast({ title: "Nozzle updated" });
    } catch {
      toast({ title: "Error", description: "Could not update nozzle.", variant: "destructive" });
    }
  };

  const handleToggleActive = async (id: number, current: boolean) => {
    try {
      await updateMutation.mutateAsync({ id, data: { isActive: !current } });
      invalidate();
    } catch {
      toast({ title: "Error", description: "Could not toggle nozzle.", variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync({ id });
      invalidate();
      toast({ title: "Nozzle removed" });
    } catch {
      toast({ title: "Error", description: "Could not delete nozzle.", variant: "destructive" });
    }
  };

  // Group by pump
  const pumps = nozzles
    ? Array.from(new Set(nozzles.map(n => n.pumpId))).sort((a, b) => a - b)
    : [];

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Configuration</h1>
          <p className="text-muted-foreground">
            Manage pumps and nozzles. Add more pumps or nozzles as your station grows.
          </p>
        </div>
        <Button onClick={() => setShowAddForm(v => !v)} variant={showAddForm ? "outline" : "default"}>
          <Plus className="mr-2 h-4 w-4" />
          Add Nozzle
        </Button>
      </div>

      {/* Add form */}
      {showAddForm && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">New Nozzle</CardTitle>
            <CardDescription>Define which pump and nozzle number this is, and what fuel it dispenses.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Pump Number</Label>
                <Input
                  type="number"
                  min="1"
                  placeholder="e.g. 3"
                  value={newPumpId}
                  onChange={e => {
                    setNewPumpId(e.target.value);
                    if (!newPumpName || newPumpName.startsWith("Pump ")) {
                      setNewPumpName(`Pump ${e.target.value}`);
                    }
                  }}
                />
              </div>
              <div className="space-y-1 sm:col-span-1">
                <Label className="text-xs">Pump Name</Label>
                <Input
                  placeholder="e.g. Pump 3"
                  value={newPumpName}
                  onChange={e => setNewPumpName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nozzle Number</Label>
                <Input
                  type="number"
                  min="1"
                  placeholder="e.g. 1"
                  value={newNozzleId}
                  onChange={e => setNewNozzleId(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fuel Type</Label>
                <Select value={newFuelType} onValueChange={v => setNewFuelType(v as "petrol" | "diesel")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="petrol">Petrol</SelectItem>
                    <SelectItem value="diesel">Diesel</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button onClick={handleAdd} disabled={createMutation.isPending} size="sm">
                {createMutation.isPending ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Check className="mr-2 h-3 w-3" />}
                Add Nozzle
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : pumps.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No pumps configured. Click "Add Nozzle" to get started.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {pumps.map(pumpId => {
            const pumpNozzles = (nozzles ?? []).filter(n => n.pumpId === pumpId).sort((a, b) => a.nozzleId - b.nozzleId);
            const pumpName = pumpNozzles[0]?.pumpName ?? `Pump ${pumpId}`;

            return (
              <Card key={pumpId}>
                <CardHeader className="pb-3 border-b">
                  <div className="flex items-center gap-3">
                    <div className="h-7 w-7 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                      {pumpId}
                    </div>
                    <div>
                      <CardTitle className="text-base">{pumpName}</CardTitle>
                      <CardDescription className="text-xs">{pumpNozzles.length} nozzle{pumpNozzles.length !== 1 ? "s" : ""}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/40">
                        <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Nozzle</th>
                        <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Fuel</th>
                        <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Pump Name</th>
                        <th className="text-center px-4 py-2 font-medium text-muted-foreground text-xs">Active</th>
                        <th className="px-4 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {pumpNozzles.map(nozzle => {
                        const isEditing = editing?.id === nozzle.id;
                        return (
                          <tr key={nozzle.id} className={cn("border-b last:border-0", !nozzle.isActive && "opacity-50")}>
                            <td className="px-4 py-3 font-mono font-medium">#{nozzle.nozzleId}</td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <Select
                                  value={editing.fuelType}
                                  onValueChange={v => setEditing(e => e ? { ...e, fuelType: v as "petrol" | "diesel" } : e)}
                                >
                                  <SelectTrigger className="h-8 w-28">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="petrol">Petrol</SelectItem>
                                    <SelectItem value="diesel">Diesel</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    nozzle.fuelType === "petrol"
                                      ? "border-orange-300 text-orange-700 bg-orange-50"
                                      : "border-slate-300 text-slate-700 bg-slate-50"
                                  )}
                                >
                                  {nozzle.fuelType.toUpperCase()}
                                </Badge>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {isEditing ? (
                                <Input
                                  value={editing.pumpName}
                                  onChange={e => setEditing(ed => ed ? { ...ed, pumpName: e.target.value } : ed)}
                                  className="h-8 w-36"
                                />
                              ) : (
                                <span className="text-muted-foreground">{nozzle.pumpName}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <Switch
                                checked={nozzle.isActive}
                                onCheckedChange={() => handleToggleActive(nozzle.id, nozzle.isActive)}
                                disabled={updateMutation.isPending}
                              />
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1 justify-end">
                                {isEditing ? (
                                  <>
                                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={handleSaveEdit} disabled={updateMutation.isPending}>
                                      <Check className="h-3.5 w-3.5 text-green-600" />
                                    </Button>
                                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(null)}>
                                      <X className="h-3.5 w-3.5 text-muted-foreground" />
                                    </Button>
                                  </>
                                ) : (
                                  <>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      onClick={() => setEditing({ id: nozzle.id, pumpName: nozzle.pumpName, fuelType: nozzle.fuelType as "petrol" | "diesel" })}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() => handleDelete(nozzle.id)}
                                      disabled={deleteMutation.isPending}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
