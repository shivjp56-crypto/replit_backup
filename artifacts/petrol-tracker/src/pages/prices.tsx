import { useState } from "react";
import { format } from "date-fns";
import { CircleDollarSign, Plus, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";

import { 
  useListPrices, 
  useUpsertPrice,
  getListPricesQueryKey,
  FuelPriceFuelType,
} from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

const priceSchema = z.object({
  fuelType: z.enum([FuelPriceFuelType.petrol, FuelPriceFuelType.diesel]),
  pricePerLitre: z.coerce.number().min(0.01, "Price must be greater than 0"),
  effectiveFrom: z.string().min(1, "Date is required")
});

type PriceFormValues = z.infer<typeof priceSchema>;

export default function Prices() {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: prices, isLoading } = useListPrices({
    query: { queryKey: getListPricesQueryKey() }
  });

  const upsertMutation = useUpsertPrice();

  const form = useForm<PriceFormValues>({
    resolver: zodResolver(priceSchema),
    defaultValues: {
      fuelType: FuelPriceFuelType.petrol,
      pricePerLitre: 0,
      effectiveFrom: format(new Date(), "yyyy-MM-dd")
    }
  });

  const onSubmit = async (values: PriceFormValues) => {
    try {
      await upsertMutation.mutateAsync({
        data: {
          fuelType: values.fuelType,
          pricePerLitre: values.pricePerLitre,
          effectiveFrom: values.effectiveFrom
        }
      });
      
      queryClient.invalidateQueries({ queryKey: getListPricesQueryKey() });
      setIsAddOpen(false);
      form.reset();
      
      toast({
        title: "Price Updated",
        description: `Successfully updated ${values.fuelType} price to $${values.pricePerLitre}.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save fuel price. Please try again.",
        variant: "destructive"
      });
    }
  };

  const petrolPrice = prices?.find(p => p.fuelType === 'petrol');
  const dieselPrice = prices?.find(p => p.fuelType === 'diesel');

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Fuel Prices</h1>
          <p className="text-slate-500">Manage current price per litre.</p>
        </div>
        
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-add-price">
              <Plus className="h-4 w-4 mr-2" />
              Update Price
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Update Fuel Price</DialogTitle>
              <DialogDescription>
                Set a new price per litre. This will be used to calculate revenue for all readings starting from the effective date.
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
                          <SelectTrigger data-testid="select-price-fuel">
                            <SelectValue placeholder="Select fuel type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={FuelPriceFuelType.petrol}>Petrol</SelectItem>
                          <SelectItem value={FuelPriceFuelType.diesel}>Diesel</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="pricePerLitre"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Price Per Litre ($)</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.001" {...field} data-testid="input-price-value" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="effectiveFrom"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Effective Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-price-date" />
                      </FormControl>
                      <FormDescription>The date this price change takes effect.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={upsertMutation.isPending} data-testid="button-save-price">
                    {upsertMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Price
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50/50 border-b">
            <CardTitle className="text-xl">Petrol</CardTitle>
            <CardDescription>Current active retail price</CardDescription>
          </CardHeader>
          <CardContent className="p-8 text-center">
            {isLoading ? (
              <Skeleton className="h-16 w-[200px] mx-auto" />
            ) : petrolPrice ? (
              <div>
                <div className="text-6xl font-bold font-mono tracking-tight text-secondary">
                  ${petrolPrice.pricePerLitre.toFixed(3)}
                </div>
                <div className="mt-4 text-sm text-slate-500">
                  Effective since: {format(new Date(petrolPrice.effectiveFrom), "PPP")}
                </div>
              </div>
            ) : (
              <div className="py-6 text-slate-500 flex flex-col items-center">
                <CircleDollarSign className="h-8 w-8 mb-3 text-slate-300" />
                <p>No active price set.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="bg-slate-50/50 border-b">
            <CardTitle className="text-xl">Diesel</CardTitle>
            <CardDescription>Current active retail price</CardDescription>
          </CardHeader>
          <CardContent className="p-8 text-center">
            {isLoading ? (
              <Skeleton className="h-16 w-[200px] mx-auto" />
            ) : dieselPrice ? (
              <div>
                <div className="text-6xl font-bold font-mono tracking-tight text-slate-800">
                  ${dieselPrice.pricePerLitre.toFixed(3)}
                </div>
                <div className="mt-4 text-sm text-slate-500">
                  Effective since: {format(new Date(dieselPrice.effectiveFrom), "PPP")}
                </div>
              </div>
            ) : (
              <div className="py-6 text-slate-500 flex flex-col items-center">
                <CircleDollarSign className="h-8 w-8 mb-3 text-slate-300" />
                <p>No active price set.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
