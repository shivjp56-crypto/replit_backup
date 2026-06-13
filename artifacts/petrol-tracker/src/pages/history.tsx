import { useState } from "react";
import { format } from "date-fns";
import { Calendar as CalendarIcon, ArrowRight, FileText, Droplet, Fuel, Coins } from "lucide-react";
import { useGetDailySummary } from "@workspace/api-client-react";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";

export default function History() {
  const [date, setDate] = useState<Date>(new Date());
  const dateStr = format(date, "yyyy-MM-dd");

  const { data: dailySummary, isLoading } = useGetDailySummary({ date: dateStr }, {
    query: { enabled: !!dateStr, queryKey: ['/api/daily-summary', { date: dateStr }] }
  });

  const hasData = dailySummary && dailySummary.nozzles && dailySummary.nozzles.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">History</h1>
          <p className="text-slate-500">Browse past daily readings and consumption.</p>
        </div>
        
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant={"outline"}
              className={cn(
                "w-[240px] justify-start text-left font-normal bg-white",
                !date && "text-muted-foreground"
              )}
              data-testid="button-history-date"
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {date ? format(date, "PPP") : <span>Pick a date</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <Calendar
              mode="single"
              selected={date}
              onSelect={(d) => d && setDate(d)}
              initialFocus
              disabled={(d) => d > new Date()}
            />
          </PopoverContent>
        </Popover>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="bg-slate-50/50 border-b">
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Report for {format(date, "MMMM do, yyyy")}
          </CardTitle>
          <CardDescription>Daily summary generated from morning and night meter readings.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 space-y-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-[400px] w-full" />
            </div>
          ) : !hasData ? (
            <div className="p-16 text-center text-slate-500">
              <FileText className="h-12 w-12 mx-auto mb-4 text-slate-300" />
              <h3 className="text-lg font-medium text-slate-900 mb-1">No data available</h3>
              <p>There are no meter readings recorded for this date.</p>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-0 border-b divide-y md:divide-y-0 md:divide-x bg-slate-50">
                <div className="p-6 text-center">
                  <div className="text-sm font-medium text-slate-500 mb-1 flex items-center justify-center gap-2">
                    <Fuel className="h-4 w-4 text-secondary" /> Petrol Sold
                  </div>
                  <div className="text-2xl font-bold font-mono text-slate-900">{dailySummary.totalPetrolLitres.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</div>
                </div>
                <div className="p-6 text-center">
                  <div className="text-sm font-medium text-slate-500 mb-1 flex items-center justify-center gap-2">
                    <Droplet className="h-4 w-4 text-slate-700" /> Diesel Sold
                  </div>
                  <div className="text-2xl font-bold font-mono text-slate-900">{dailySummary.totalDieselLitres.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</div>
                </div>
                <div className="p-6 text-center">
                  <div className="text-sm font-medium text-slate-500 mb-1 flex items-center justify-center gap-2">
                    <Coins className="h-4 w-4 text-primary" /> Total Revenue
                  </div>
                  <div className="text-2xl font-bold font-mono text-primary">₹{dailySummary.totalRevenue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                </div>
              </div>

              <div className="p-6">
                <h3 className="text-lg font-semibold mb-4">Nozzle Readings Breakdown</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-100 text-slate-600 border-b">
                      <tr>
                        <th className="px-4 py-3 font-semibold rounded-tl-md">Nozzle</th>
                        <th className="px-4 py-3 font-semibold">Fuel</th>
                        <th className="px-4 py-3 font-semibold text-right">Opening (L)</th>
                        <th className="px-4 py-3 font-semibold text-center"></th>
                        <th className="px-4 py-3 font-semibold text-right">Closing (L)</th>
                        <th className="px-4 py-3 font-semibold text-right bg-slate-200/50">Consumed (L)</th>
                        <th className="px-4 py-3 font-semibold text-right rounded-tr-md">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dailySummary.nozzles.map((nozzle, i) => (
                        <tr key={`${nozzle.pumpId}-${nozzle.nozzleId}`} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3 font-medium text-slate-900">{nozzle.nozzleLabel}</td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              "text-[10px] px-2 py-0.5 rounded-full font-bold tracking-wider",
                              nozzle.fuelType === 'petrol' ? "bg-slate-200 text-slate-800" : "bg-slate-800 text-slate-100"
                            )}>
                              {nozzle.fuelType.toUpperCase()}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600">
                            {nozzle.openingReading !== null ? nozzle.openingReading.toFixed(2) : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="px-4 py-3 text-center text-slate-300">
                            <ArrowRight className="h-4 w-4 inline-block" />
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-600">
                            {nozzle.closingReading !== null ? nozzle.closingReading.toFixed(2) : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 bg-slate-50/50">
                            {nozzle.consumption !== null ? nozzle.consumption.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : <span className="text-slate-300">-</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-medium text-primary">
                            {nozzle.revenue !== null ? `₹${nozzle.revenue.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : <span className="text-slate-300">-</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
