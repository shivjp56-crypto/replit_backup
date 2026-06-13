import { useState, useEffect } from "react";
import { format, subDays } from "date-fns";
import { Calendar as CalendarIcon, Save, Loader2 } from "lucide-react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";

import {
  useListReadings,
  useListNozzleConfig,
  useCreateReading,
  useUpdateReading,
  getListReadingsQueryKey,
  getGetDailySummaryQueryKey,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const readingSchema = z.object({
  id: z.number().optional(),
  pumpId: z.number(),
  nozzleId: z.number(),
  label: z.string(),
  fuelType: z.enum(["petrol", "diesel"]),
  meterValue: z.coerce.number().min(0, "Must be 0 or greater"),
  notes: z.string().optional(),
});

const formSchema = z.object({
  readings: z.array(readingSchema),
});

type FormValues = z.infer<typeof formSchema>;
type NozzleRow = { pumpId: number; nozzleId: number; label: string; fuelType: "petrol" | "diesel" };

export default function Readings() {
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");
  const prevDateStr = format(subDays(date, 1), "yyyy-MM-dd");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Active nozzle configuration from DB
  const { data: nozzleConfig, isLoading: isLoadingConfig } = useListNozzleConfig({ activeOnly: true });

  // Tonight's closing readings
  const { data: closingReadings, isLoading: isLoadingClosing } = useListReadings(
    { date: dateStr },
    { query: { enabled: !!dateStr, queryKey: getListReadingsQueryKey({ date: dateStr }) } }
  );

  // Yesterday's closing readings = opening reference
  const { data: openingReadings, isLoading: isLoadingOpening } = useListReadings(
    { date: prevDateStr },
    { query: { enabled: !!prevDateStr, queryKey: getListReadingsQueryKey({ date: prevDateStr }) } }
  );

  const createMutation = useCreateReading();
  const updateMutation = useUpdateReading();

  const nozzleRows: NozzleRow[] = (nozzleConfig ?? []).map(n => ({
    pumpId: n.pumpId,
    nozzleId: n.nozzleId,
    label: `${n.pumpName} - Nozzle ${n.nozzleId} (${n.fuelType.charAt(0).toUpperCase() + n.fuelType.slice(1)})`,
    fuelType: n.fuelType as "petrol" | "diesel",
  }));

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { readings: [] },
  });

  const { fields } = useFieldArray({ control: form.control, name: "readings" });
  const watchedReadings = form.watch("readings");

  // Re-initialise form whenever config or date's existing readings change
  useEffect(() => {
    if (!nozzleConfig) return;
    const nightReadings = (closingReadings ?? []).filter(r => r.readingType === "night");
    const rows = nozzleRows.map(config => {
      const existing = nightReadings.find(
        r => r.pumpId === config.pumpId && r.nozzleId === config.nozzleId
      );
      return {
        id: existing?.id,
        pumpId: config.pumpId,
        nozzleId: config.nozzleId,
        label: config.label,
        fuelType: config.fuelType,
        meterValue: existing ? Number(existing.meterValue) : 0,
        notes: existing?.notes ?? "",
      };
    });
    form.reset({ readings: rows });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nozzleConfig, closingReadings]);

  const getOpeningValue = (pumpId: number, nozzleId: number): number | null => {
    if (!openingReadings) return null;
    const prev = openingReadings.find(
      r => r.readingType === "night" && r.pumpId === pumpId && r.nozzleId === nozzleId
    );
    return prev ? Number(prev.meterValue) : null;
  };

  const getConsumption = (pumpId: number, nozzleId: number, closingVal: number): number | null => {
    const opening = getOpeningValue(pumpId, nozzleId);
    if (opening === null || closingVal <= 0) return null;
    return Math.max(0, closingVal - opening);
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const promises = values.readings.map(reading => {
        if (reading.id) {
          return updateMutation.mutateAsync({
            id: reading.id,
            data: { meterValue: reading.meterValue, notes: reading.notes },
          });
        }
        return createMutation.mutateAsync({
          data: {
            date: dateStr,
            readingType: "night",
            pumpId: reading.pumpId,
            nozzleId: reading.nozzleId,
            fuelType: reading.fuelType,
            meterValue: reading.meterValue,
            notes: reading.notes,
          },
        });
      });

      await Promise.all(promises);
      queryClient.invalidateQueries({ queryKey: getListReadingsQueryKey({ date: dateStr }) });
      queryClient.invalidateQueries({ queryKey: getGetDailySummaryQueryKey({ date: dateStr }) });
      toast({ title: "Readings Saved", description: `Closing readings saved for ${format(date, "PP")}.` });
    } catch {
      toast({ title: "Error Saving Readings", description: "There was a problem saving your readings.", variant: "destructive" });
    }
  };

  const isLoading = isLoadingConfig || isLoadingClosing || isLoadingOpening;
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  // Group nozzle fields by pumpId
  const pumpIds = Array.from(new Set(nozzleRows.map(n => n.pumpId))).sort((a, b) => a - b);

  const renderPump = (pumpId: number) => {
    const pumpLabel = nozzleRows.find(n => n.pumpId === pumpId)?.label.split(" - ")[0] ?? `Pump ${pumpId}`;
    const pumpFields = fields.filter(f => f.pumpId === pumpId);

    return (
      <div key={pumpId} className="space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b">
          <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">
            {pumpId}
          </div>
          <h3 className="font-semibold text-base">{pumpLabel}</h3>
        </div>

        <div className="grid grid-cols-3 gap-2 px-1">
          <span className="text-xs font-medium text-muted-foreground">Nozzle</span>
          <span className="text-xs font-medium text-muted-foreground">Opening (prev. night)</span>
          <span className="text-xs font-medium text-muted-foreground">Closing (tonight)</span>
        </div>

        {pumpFields.map(field => {
          const actualIndex = fields.findIndex(f => f.id === field.id);
          const openingVal = getOpeningValue(field.pumpId, field.nozzleId);
          const currentClosing = Number(watchedReadings[actualIndex]?.meterValue) || 0;
          const consumption = getConsumption(field.pumpId, field.nozzleId, currentClosing);

          return (
            <div
              key={field.id}
              className="rounded-lg border bg-card p-3 space-y-2"
              data-testid={`nozzle-card-${field.pumpId}-${field.nozzleId}`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    {field.label.split(" - ")[1]}
                  </span>
                  <span className={cn(
                    "text-xs px-2 py-0.5 rounded-full font-medium",
                    field.fuelType === "petrol"
                      ? "bg-orange-100 text-orange-800"
                      : "bg-slate-200 text-slate-700"
                  )}>
                    {field.fuelType.toUpperCase()}
                  </span>
                </div>
                {consumption !== null && (
                  <span className="text-xs text-muted-foreground font-mono">
                    Consumed:{" "}
                    <span className="text-foreground font-semibold">{consumption.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Opening (L)</label>
                  <div
                    className="h-9 px-3 rounded-md border bg-muted/50 flex items-center font-mono text-sm text-muted-foreground"
                    data-testid={`text-opening-${field.pumpId}-${field.nozzleId}`}
                  >
                    {openingVal !== null
                      ? openingVal.toFixed(2)
                      : <span className="italic text-xs">No prev. reading</span>}
                  </div>
                </div>

                <FormField
                  control={form.control}
                  name={`readings.${actualIndex}.meterValue`}
                  render={({ field: formField }) => (
                    <FormItem className="space-y-1">
                      <FormLabel className="text-xs text-muted-foreground">Closing (L)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          {...formField}
                          className="font-mono"
                          data-testid={`input-closing-${field.pumpId}-${field.nozzleId}`}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Enter Readings</h1>
        <p className="text-muted-foreground">
          Enter tonight's closing meter readings. Opening values are carried over automatically from the previous night.
        </p>
      </div>

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1">
              <CardTitle>Closing Readings</CardTitle>
              <CardDescription>
                {format(date, "EEEE, MMMM d, yyyy")} — Opening from {format(subDays(date, 1), "MMM d")}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-muted-foreground">Date:</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("w-[180px] justify-start text-left font-normal", !date && "text-muted-foreground")}
                    data-testid="button-reading-date"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "PP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={d => d && setDate(d)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : pumpIds.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              No nozzles configured. Go to{" "}
              <a href="/configuration" className="underline text-primary">Configuration</a>{" "}
              to set up your pumps and nozzles.
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                <div className={cn(
                  "grid gap-8",
                  pumpIds.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 max-w-md"
                )}>
                  {pumpIds.map(renderPump)}
                </div>

                <div className="pt-4 border-t flex justify-end">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    size="lg"
                    className="w-full sm:w-auto"
                    data-testid="button-save-readings"
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-2 h-4 w-4" />
                    )}
                    Save Closing Readings
                  </Button>
                </div>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
