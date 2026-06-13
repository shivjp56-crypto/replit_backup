import { useState, useEffect } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Save, AlertCircle, Loader2 } from "lucide-react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";

import { 
  useListReadings, 
  useCreateReading, 
  useUpdateReading,
  getListReadingsQueryKey,
  ReadingFuelType,
  ReadingInputReadingType,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const NOZZLES_CONFIG = [
  { pumpId: 1, nozzleId: 1, label: "Pump 1 - Nozzle 1 (Petrol)", fuelType: ReadingFuelType.petrol },
  { pumpId: 1, nozzleId: 2, label: "Pump 1 - Nozzle 2 (Petrol)", fuelType: ReadingFuelType.petrol },
  { pumpId: 1, nozzleId: 3, label: "Pump 1 - Nozzle 3 (Diesel)", fuelType: ReadingFuelType.diesel },
  { pumpId: 1, nozzleId: 4, label: "Pump 1 - Nozzle 4 (Diesel)", fuelType: ReadingFuelType.diesel },
  { pumpId: 2, nozzleId: 1, label: "Pump 2 - Nozzle 1 (Petrol)", fuelType: ReadingFuelType.petrol },
  { pumpId: 2, nozzleId: 2, label: "Pump 2 - Nozzle 2 (Petrol)", fuelType: ReadingFuelType.petrol },
  { pumpId: 2, nozzleId: 3, label: "Pump 2 - Nozzle 3 (Diesel)", fuelType: ReadingFuelType.diesel },
  { pumpId: 2, nozzleId: 4, label: "Pump 2 - Nozzle 4 (Diesel)", fuelType: ReadingFuelType.diesel },
];

const readingSchema = z.object({
  id: z.number().optional(), // undefined means create
  pumpId: z.number(),
  nozzleId: z.number(),
  label: z.string(),
  fuelType: z.enum([ReadingFuelType.petrol, ReadingFuelType.diesel]),
  meterValue: z.coerce.number().min(0, "Must be positive"),
  notes: z.string().optional(),
});

const formSchema = z.object({
  readings: z.array(readingSchema)
});

type FormValues = z.infer<typeof formSchema>;

export default function Readings() {
  const [date, setDate] = useState<Date>(new Date());
  const [readingType, setReadingType] = useState<ReadingInputReadingType>(ReadingInputReadingType.morning);
  const dateStr = format(date, "yyyy-MM-dd");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: allReadingsForDate, isLoading: isLoadingReadings } = useListReadings({ date: dateStr }, {
    query: { enabled: !!dateStr, queryKey: getListReadingsQueryKey({ date: dateStr }) }
  });

  const createMutation = useCreateReading();
  const updateMutation = useUpdateReading();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      readings: NOZZLES_CONFIG.map(n => ({
        ...n,
        meterValue: 0,
        notes: "",
      }))
    }
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: "readings"
  });

  // Load existing readings into the form
  useEffect(() => {
    if (!allReadingsForDate) return;

    // Filter readings by the selected type
    const matchedReadings = allReadingsForDate.filter(r => r.readingType === readingType);

    const newFormValues = NOZZLES_CONFIG.map(config => {
      const existing = matchedReadings.find(r => r.pumpId === config.pumpId && r.nozzleId === config.nozzleId);
      if (existing) {
        return {
          id: existing.id,
          pumpId: config.pumpId,
          nozzleId: config.nozzleId,
          label: config.label,
          fuelType: config.fuelType,
          meterValue: existing.meterValue,
          notes: existing.notes || "",
        };
      }
      return {
        ...config,
        meterValue: 0,
        notes: "",
      };
    });

    form.reset({ readings: newFormValues });
  }, [allReadingsForDate, readingType, form]);

  const onSubmit = async (values: FormValues) => {
    try {
      const promises = values.readings.map(reading => {
        if (reading.id) {
          // Update existing
          return updateMutation.mutateAsync({
            id: reading.id,
            data: { meterValue: reading.meterValue, notes: reading.notes }
          });
        } else {
          // Create new
          return createMutation.mutateAsync({
            data: {
              date: dateStr,
              readingType,
              pumpId: reading.pumpId,
              nozzleId: reading.nozzleId,
              fuelType: reading.fuelType as any,
              meterValue: reading.meterValue,
              notes: reading.notes
            }
          });
        }
      });

      await Promise.all(promises);
      
      queryClient.invalidateQueries({ queryKey: getListReadingsQueryKey({ date: dateStr }) });
      queryClient.invalidateQueries({ queryKey: ['/api/daily-summary'] });
      
      toast({
        title: "Readings Saved",
        description: `Successfully saved ${readingType} readings for ${format(date, "PP")}.`,
      });
    } catch (error) {
      toast({
        title: "Error Saving Readings",
        description: "There was a problem saving your meter readings. Please try again.",
        variant: "destructive"
      });
    }
  };

  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Enter Readings</h1>
        <p className="text-slate-500">Record morning or night meter readings for all nozzles.</p>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="bg-slate-50/50 border-b">
          <div className="flex flex-col md:flex-row gap-4 items-start md:items-center">
            <div className="flex-1">
              <CardTitle>Session Details</CardTitle>
              <CardDescription>Select the date and reading type.</CardDescription>
            </div>
            
            <div className="flex flex-wrap gap-4 items-center">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700">Date:</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={"outline"}
                      className={cn(
                        "w-[180px] justify-start text-left font-normal bg-white",
                        !date && "text-muted-foreground"
                      )}
                      data-testid="button-reading-date"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {date ? format(date, "PP") : <span>Pick a date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={(d) => d && setDate(d)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-slate-700">Type:</span>
                <Select value={readingType} onValueChange={(val) => setReadingType(val as ReadingInputReadingType)}>
                  <SelectTrigger className="w-[140px] bg-white" data-testid="select-reading-type">
                    <SelectValue placeholder="Reading Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ReadingInputReadingType.morning}>Morning (Open)</SelectItem>
                    <SelectItem value={ReadingInputReadingType.night}>Night (Close)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {isLoadingReadings ? (
            <div className="py-12 flex justify-center items-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  {/* PUMP 1 */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b pb-2">
                      <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">1</div>
                      <h3 className="font-semibold text-lg">Pump 1</h3>
                    </div>
                    {fields.filter(f => f.pumpId === 1).map((field, index) => {
                      const actualIndex = fields.findIndex(f => f.id === field.id);
                      return (
                        <div key={field.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex flex-col gap-3">
                          <div className="flex justify-between items-center">
                            <span className="font-medium text-sm text-slate-800">{field.label.split(' - ')[1]}</span>
                            <span className={cn(
                              "text-xs px-2 py-0.5 rounded-full font-medium",
                              field.fuelType === 'petrol' ? "bg-slate-200 text-slate-800" : "bg-slate-800 text-slate-100"
                            )}>
                              {field.fuelType.toUpperCase()}
                            </span>
                          </div>
                          <FormField
                            control={form.control}
                            name={`readings.${actualIndex}.meterValue`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs text-slate-500">Meter Reading (L)</FormLabel>
                                <FormControl>
                                  <Input type="number" step="0.01" {...field} className="font-mono" data-testid={`input-meter-1-${field.name}`} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* PUMP 2 */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b pb-2">
                      <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs">2</div>
                      <h3 className="font-semibold text-lg">Pump 2</h3>
                    </div>
                    {fields.filter(f => f.pumpId === 2).map((field, index) => {
                      const actualIndex = fields.findIndex(f => f.id === field.id);
                      return (
                        <div key={field.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex flex-col gap-3">
                          <div className="flex justify-between items-center">
                            <span className="font-medium text-sm text-slate-800">{field.label.split(' - ')[1]}</span>
                            <span className={cn(
                              "text-xs px-2 py-0.5 rounded-full font-medium",
                              field.fuelType === 'petrol' ? "bg-slate-200 text-slate-800" : "bg-slate-800 text-slate-100"
                            )}>
                              {field.fuelType.toUpperCase()}
                            </span>
                          </div>
                          <FormField
                            control={form.control}
                            name={`readings.${actualIndex}.meterValue`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs text-slate-500">Meter Reading (L)</FormLabel>
                                <FormControl>
                                  <Input type="number" step="0.01" {...field} className="font-mono" data-testid={`input-meter-2-${field.name}`} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-6 border-t flex justify-end">
                  <Button type="submit" disabled={isSubmitting} size="lg" className="w-full sm:w-auto" data-testid="button-save-readings">
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save All Readings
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
