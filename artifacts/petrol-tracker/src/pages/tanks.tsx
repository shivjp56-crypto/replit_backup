import { useState } from "react";
import { format } from "date-fns";
import { Container, Calendar as CalendarIcon, Plus, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";

import { 
  useListTanks, 
  useCreateTankStock,
  useUpdateTankStock,
  getListTanksQueryKey,
  TankStockFuelType,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

const tankSchema = z.object({
  fuelType: z.enum([TankStockFuelType.petrol, TankStockFuelType.diesel]),
  stockLitres: z.coerce.number().min(0, "Must be positive"),
  deliveryLitres: z.coerce.number().min(0).optional().or(z.literal(0)),
  notes: z.string().optional()
});

type TankFormValues = z.infer<typeof tankSchema>;

export default function Tanks() {
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: tanks, isLoading } = useListTanks({ date: dateStr }, {
    query: { enabled: !!dateStr, queryKey: getListTanksQueryKey({ date: dateStr }) }
  });

  const createMutation = useCreateTankStock();
  const updateMutation = useUpdateTankStock();

  const form = useForm<TankFormValues>({
    resolver: zodResolver(tankSchema),
    defaultValues: {
      fuelType: TankStockFuelType.petrol,
      stockLitres: 0,
      deliveryLitres: 0,
      notes: ""
    }
  });

  const onSubmit = async (values: TankFormValues) => {
    try {
      await createMutation.mutateAsync({
        data: {
          date: dateStr,
          fuelType: values.fuelType,
          stockLitres: values.stockLitres,
          deliveryLitres: values.deliveryLitres,
          notes: values.notes
        }
      });
      
      queryClient.invalidateQueries({ queryKey: getListTanksQueryKey({ date: dateStr }) });
      setIsAddOpen(false);
      form.reset();
      
      toast({
        title: "Tank Stock Recorded",
        description: "Successfully recorded tank dip for " + format(date, "PP"),
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save tank stock. Please try again.",
        variant: "destructive"
      });
    }
  };

  const petrolTank = tanks?.find(t => t.fuelType === 'petrol');
  const dieselTank = tanks?.find(t => t.fuelType === 'diesel');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Tank Stock</h1>
          <p className="text-slate-500">Record morning dip readings and deliveries.</p>
        </div>
        
        <div className="flex gap-3">
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn(
                  "w-[200px] justify-start text-left font-normal bg-white",
                  !date && "text-muted-foreground"
                )}
                data-testid="button-tank-date"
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

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-tank-reading">
                <Plus className="h-4 w-4 mr-2" />
                Add Reading
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Tank Reading</DialogTitle>
                <DialogDescription>
                  Record tank dip for {format(date, "PP")}
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
                  <FormField
                    control={form.control}
                    name="fuelType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fuel Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-tank-fuel">
                              <SelectValue placeholder="Select fuel type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={TankStockFuelType.petrol}>Petrol</SelectItem>
                            <SelectItem value={TankStockFuelType.diesel}>Diesel</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="stockLitres"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Stock / Dip Reading (L)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1" {...field} data-testid="input-tank-stock" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="deliveryLitres"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Delivery Received (L)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1" {...field} data-testid="input-tank-delivery" />
                        </FormControl>
                        <FormDescription>Leave as 0 if no delivery received today.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Notes (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="E.g. Pump calibration done" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={createMutation.isPending} data-testid="button-save-tank">
                      {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Save Reading
                    </Button>
                  </div>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-t-4 border-t-secondary shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 bg-slate-50/50">
            <div>
              <CardTitle>Petrol Tank</CardTitle>
              <CardDescription>{format(date, "PP")}</CardDescription>
            </div>
            <Container className="h-8 w-8 text-secondary/50" />
          </CardHeader>
          <CardContent className="p-6">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-[150px]" />
                <Skeleton className="h-5 w-[100px]" />
              </div>
            ) : petrolTank ? (
              <div className="space-y-6">
                <div>
                  <div className="text-sm font-medium text-slate-500 mb-1">Morning Dip Reading</div>
                  <div className="text-4xl font-bold font-mono text-slate-900">{petrolTank.stockLitres.toLocaleString()} L</div>
                </div>
                
                {petrolTank.deliveryLitres ? (
                  <div className="p-4 bg-secondary/10 rounded-lg border border-secondary/20">
                    <div className="text-sm font-medium text-secondary-foreground mb-1">Delivery Received</div>
                    <div className="text-xl font-bold font-mono text-secondary-foreground">+{petrolTank.deliveryLitres.toLocaleString()} L</div>
                  </div>
                ) : (
                  <div className="text-sm text-slate-400 italic">No delivery recorded today.</div>
                )}

                {petrolTank.notes && (
                  <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded border">
                    <span className="font-semibold text-slate-800">Notes:</span> {petrolTank.notes}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Container className="h-10 w-10 mx-auto mb-3 text-slate-300" />
                <p>No reading recorded for Petrol tank on this date.</p>
                <Button variant="link" className="text-secondary mt-2" onClick={() => {
                  form.setValue("fuelType", TankStockFuelType.petrol);
                  setIsAddOpen(true);
                }}>Record now</Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-slate-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 bg-slate-50/50">
            <div>
              <CardTitle>Diesel Tank</CardTitle>
              <CardDescription>{format(date, "PP")}</CardDescription>
            </div>
            <Container className="h-8 w-8 text-slate-800/50" />
          </CardHeader>
          <CardContent className="p-6">
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-[150px]" />
                <Skeleton className="h-5 w-[100px]" />
              </div>
            ) : dieselTank ? (
              <div className="space-y-6">
                <div>
                  <div className="text-sm font-medium text-slate-500 mb-1">Morning Dip Reading</div>
                  <div className="text-4xl font-bold font-mono text-slate-900">{dieselTank.stockLitres.toLocaleString()} L</div>
                </div>
                
                {dieselTank.deliveryLitres ? (
                  <div className="p-4 bg-slate-100 rounded-lg border border-slate-200">
                    <div className="text-sm font-medium text-slate-800 mb-1">Delivery Received</div>
                    <div className="text-xl font-bold font-mono text-slate-900">+{dieselTank.deliveryLitres.toLocaleString()} L</div>
                  </div>
                ) : (
                  <div className="text-sm text-slate-400 italic">No delivery recorded today.</div>
                )}

                {dieselTank.notes && (
                  <div className="text-sm text-slate-600 bg-slate-50 p-3 rounded border">
                    <span className="font-semibold text-slate-800">Notes:</span> {dieselTank.notes}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Container className="h-10 w-10 mx-auto mb-3 text-slate-300" />
                <p>No reading recorded for Diesel tank on this date.</p>
                <Button variant="link" className="text-slate-800 mt-2" onClick={() => {
                  form.setValue("fuelType", TankStockFuelType.diesel);
                  setIsAddOpen(true);
                }}>Record now</Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
