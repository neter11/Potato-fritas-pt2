import { useState, useRef, useMemo } from "react";
import { Upload, Download, Trash2, Database, Layout, Filter, Zap, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";

export default function Home() {
  const [isProcessing, setIsProcessing] = useState(false);
  const [oldFiles, setOldFiles] = useState<File[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  
  // Stats
  const [totalOldLines, setTotalOldLines] = useState<number>(0);
  const [totalNewLines, setTotalNewLines] = useState<number>(0);
  const [newDuplicatesRemoved, setNewDuplicatesRemoved] = useState<number>(0);
  const [excludedByOld, setExcludedByOld] = useState<number>(0);
  const [uniqueNewLines, setUniqueNewLines] = useState<string[]>([]);
  const [hasProcessed, setHasProcessed] = useState(false);
  const [detectedCountries, setDetectedCountries] = useState<string[]>([]);

  // Filters
  const [mailFilter, setMailFilter] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<number | null>(null);
  const [onlyWithMails, setOnlyWithMails] = useState(false);
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [activeCountryFilter, setActiveCountryFilter] = useState<string[]>([]);
  const [dateFilter, setDateFilter] = useState<string>("none");
  const [activeDateFilter, setActiveDateFilter] = useState<string>("none");

  const oldFileInputRef = useRef<HTMLInputElement>(null);
  const newFileInputRef = useRef<HTMLInputElement>(null);

  function extractDateOnly(line: string) {
    const match = line.match(/Date\s*=\s*([0-9]{4}-[0-9]{2}-[0-9]{2})/i);
    if (!match) return null;
    const [year, month, day] = match[1].split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function passesLast3MonthsFilter(line: string, filterValue: string) {
    if (filterValue === "none") return true;
    const lineDate = extractDateOnly(line);
    if (!lineDate) return false;
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const diffMs = todayUTC.getTime() - lineDate.getTime();
    if (diffMs < 0) return false;
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    return diffDays <= 90;
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'old' | 'new') => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFiles = Array.from(e.target.files).filter(f => f.name.endsWith('.txt'));
      if (selectedFiles.length > 0) {
        if (type === 'old') {
          setOldFiles(prev => [...prev, ...selectedFiles]);
        } else {
          setNewFiles(prev => [...prev, ...selectedFiles]);
        }
      }
    }
    e.target.value = "";
  };

  const removeFile = (idx: number, type: 'old' | 'new') => {
    if (type === 'old') {
      setOldFiles(oldFiles.filter((_, i) => i !== idx));
    } else {
      setNewFiles(newFiles.filter((_, i) => i !== idx));
    }
  };

  const clearAll = () => {
    setOldFiles([]);
    setNewFiles([]);
    setTotalOldLines(0);
    setTotalNewLines(0);
    setNewDuplicatesRemoved(0);
    setExcludedByOld(0);
    setUniqueNewLines([]);
    setHasProcessed(false);
    setMailFilter("");
    setActiveFilter(null);
    setOnlyWithMails(false);
    setSelectedCountries([]);
    setActiveCountryFilter([]);
    setDetectedCountries([]);
    setDateFilter("none");
    setActiveDateFilter("none");
  };

  async function getAllLines(files: File[]) {
    let allLines: string[] = [];
    for (const file of files) {
      const text = await file.text();
      // Split by newline and keep original formatting
      allLines = allLines.concat(text.split(/\r?\n/));
    }
    return allLines;
  }

  const processComparison = async () => {
    if (newFiles.length === 0) return;
    setIsProcessing(true);
    
    try {
      const rawOldLines = await getAllLines(oldFiles);
      const rawNewLines = await getAllLines(newFiles);

      // OLD DB: merge, trim, remove empty, deduplicate
      const oldDeduplicated = new Set(
        rawOldLines
          .map(l => l.trim())
          .filter(l => l !== "")
      );

      // NEW DB: merge, trim, remove empty, deduplicate
      const newProcessed = rawNewLines
        .map(l => l.trim())
        .filter(l => l !== "");
      
      const newDeduplicatedArr = [...new Set(newProcessed)];
      const duplicatesRemovedCount = newProcessed.length - newDeduplicatedArr.length;

      // Compare: Keep only new lines not in old
      const uniqueNew = newDeduplicatedArr.filter(line => !oldDeduplicated.has(line));
      const excludedCount = newDeduplicatedArr.length - uniqueNew.length;

      // Extract countries for filter
      const countriesSet = new Set<string>();
      const countryRegex = /Country\s*=\s*([A-Za-z]{2})/i;
      uniqueNew.forEach(line => {
        const match = line.match(countryRegex);
        if (match) countriesSet.add(match[1].toUpperCase());
        else countriesSet.add("UNKNOWN");
      });

      setTotalOldLines(oldDeduplicated.size);
      setTotalNewLines(newProcessed.length);
      setNewDuplicatesRemoved(duplicatesRemovedCount);
      setExcludedByOld(excludedCount);
      setUniqueNewLines(uniqueNew);
      setDetectedCountries(Array.from(countriesSet).sort());
      setHasProcessed(true);
    } catch (error) {
      console.error("Error comparing databases:", error);
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredLines = useMemo(() => {
    const countryRegex = /Country\s*=\s*([A-Za-z]{2})/i;
    return uniqueNewLines.filter(line => {
      // 1. Country Filter
      if (activeCountryFilter.length > 0) {
        const match = line.match(countryRegex);
        const country = match ? match[1].toUpperCase() : "UNKNOWN";
        if (!activeCountryFilter.includes(country)) return false;
      }

      // 2. Mail Filter
      const mailMatch = line.match(/Mails\s*=\s*(\d+)/i);
      const hasMailsField = mailMatch !== null;
      if (onlyWithMails && !hasMailsField) return false;
      if (activeFilter !== null && hasMailsField) {
        const mails = parseInt(mailMatch[1]);
        if (mails < activeFilter) return false;
      }
      
      // 3. Last 3 Months filter
      return passesLast3MonthsFilter(line, activeDateFilter);
    });
  }, [uniqueNewLines, activeFilter, onlyWithMails, activeCountryFilter, activeDateFilter]);

  const applyFilter = () => {
    const val = parseInt(mailFilter);
    setActiveFilter(isNaN(val) ? null : val);
    setActiveCountryFilter(selectedCountries);
    setActiveDateFilter(dateFilter);
  };

  const toggleCountry = (country: string) => {
    setSelectedCountries(prev => 
      prev.includes(country) ? prev.filter(c => c !== country) : [...prev, country]
    );
  };

  const downloadTxt = () => {
    if (filteredLines.length === 0) return;
    const content = filteredLines.join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `unique_filtered_database_${new Date().getTime()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen p-6 md:p-12 max-w-6xl mx-auto flex flex-col gap-8 bg-black text-green-500 selection:bg-green-500/30">
      {/* Header */}
      <header className="flex items-center gap-4 border-b border-green-500/30 pb-6">
        <div className="bg-green-500/10 p-3 rounded-lg border border-green-500/50 shadow-[0_0_15px_rgba(0,255,136,0.2)]">
          <Database className="w-8 h-8 text-green-500" />
        </div>
        <div>
          <h1 className="text-3xl md:text-4xl font-display font-bold tracking-wider text-green-500 drop-shadow-[0_0_8px_rgba(0,255,136,0.5)]">
            SYS::DATABASE_LINE_FILTER
          </h1>
          <p className="text-green-500/70 font-mono mt-1 text-sm">
            [ SECURE MULTI-DATABASE COMPARE & FILTER v2.1.0 ]
          </p>
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-1">
        {/* Left Column - Input & Controls */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <Tabs defaultValue="upload" className="w-full">
            <TabsList className="w-full grid grid-cols-2 bg-black border border-green-500/20 mb-4 p-1">
              <TabsTrigger value="upload" className="font-display text-xs data-[state=active]:bg-green-500 data-[state=active]:text-black">
                <Upload className="w-3 h-3 mr-2" /> UPLOAD
              </TabsTrigger>
              <TabsTrigger value="filters" className="font-display text-xs data-[state=active]:bg-green-500 data-[state=active]:text-black">
                <Filter className="w-3 h-3 mr-2" /> FILTROS
              </TabsTrigger>
            </TabsList>

            <TabsContent value="upload">
              <div className="space-y-4">
                {/* OLD DATABASE SECTION */}
                <Card className="border-green-500/20 bg-black/50 backdrop-blur">
                  <CardContent className="p-4">
                    <Label className="font-mono text-xs text-green-500/50 mb-2 block uppercase">Upload Old Database (Base):</Label>
                    <div 
                      className="border border-dashed border-green-500/30 rounded p-4 text-center cursor-pointer hover:border-green-500/50 transition-colors"
                      onClick={() => !isProcessing && oldFileInputRef.current?.click()}
                    >
                      <input type="file" ref={oldFileInputRef} multiple accept=".txt" className="hidden" onChange={(e) => handleFileSelect(e, 'old')} disabled={isProcessing} />
                      <FileText className="w-5 h-5 mx-auto mb-2 text-green-500/30" />
                      <span className="text-xs font-mono">DRAG & DROP OR SELECT OLD FILES</span>
                    </div>
                    {oldFiles.length > 0 && (
                      <ScrollArea className="h-24 mt-2 border border-green-500/10 rounded bg-black p-2">
                        {oldFiles.map((f, i) => (
                          <div key={i} className="flex justify-between items-center text-[10px] font-mono p-1 border-b border-green-500/5">
                            <span className="truncate flex-1">{f.name}</span>
                            <Trash2 className="w-3 h-3 text-red-500 cursor-pointer ml-2 hover:scale-110" onClick={() => removeFile(i, 'old')} />
                          </div>
                        ))}
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>

                {/* NEW DATABASE SECTION */}
                <Card className="border-green-500/20 bg-black/50 backdrop-blur">
                  <CardContent className="p-4">
                    <Label className="font-mono text-xs text-green-500 mb-2 block uppercase">Upload New Database (Check):</Label>
                    <div 
                      className="border border-dashed border-green-500/50 rounded p-4 text-center cursor-pointer hover:border-green-500 shadow-[0_0_10px_rgba(0,255,136,0.1)] transition-all"
                      onClick={() => !isProcessing && newFileInputRef.current?.click()}
                    >
                      <input type="file" ref={newFileInputRef} multiple accept=".txt" className="hidden" onChange={(e) => handleFileSelect(e, 'new')} disabled={isProcessing} />
                      <Upload className="w-5 h-5 mx-auto mb-2 text-green-500/70" />
                      <span className="text-xs font-mono">DRAG & DROP OR SELECT NEW FILES</span>
                    </div>
                    {newFiles.length > 0 && (
                      <ScrollArea className="h-24 mt-2 border border-green-500/10 rounded bg-black p-2">
                        {newFiles.map((f, i) => (
                          <div key={i} className="flex justify-between items-center text-[10px] font-mono p-1 border-b border-green-500/5">
                            <span className="truncate flex-1">{f.name}</span>
                            <Trash2 className="w-3 h-3 text-red-500 cursor-pointer ml-2 hover:scale-110" onClick={() => removeFile(i, 'new')} />
                          </div>
                        ))}
                      </ScrollArea>
                    )}
                  </CardContent>
                </Card>

                <div className="flex gap-2 mt-4">
                  <Button variant="outline" className="flex-1 border-red-500 text-red-500 hover:bg-red-500/10 font-mono text-xs" onClick={clearAll} disabled={isProcessing}>
                    <Trash2 className="w-4 h-4 mr-2" /> CLEAR ALL
                  </Button>
                  <Button 
                    className="flex-[2] bg-green-500 text-black hover:bg-green-400 font-display tracking-widest shadow-[0_0_20px_rgba(0,255,136,0.4)]"
                    onClick={processComparison}
                    disabled={isProcessing || newFiles.length === 0}
                  >
                    {isProcessing ? (
                      <><Zap className="w-4 h-4 mr-2 animate-bounce" /> PROCESSING...</>
                    ) : (
                      <><Zap className="w-4 h-4 mr-2" /> COMPARE DATABASES</>
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="filters">
              <Card className="border-green-500/20 bg-black backdrop-blur">
                <CardContent className="p-6">
                  <h2 className="font-display text-xl mb-6 text-green-500 flex items-center gap-2">
                    <Filter className="w-5 h-5" /> ADVANCED_FILTERS
                  </h2>
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <Label className="text-xs font-mono text-green-500/70">FILTRAR PAÍS ESCOLHIDO:</Label>
                      <ScrollArea className="h-40 border border-green-500/20 rounded-md bg-black p-3">
                        <div className="grid grid-cols-2 gap-2">
                          {["US", "BR", "AU", "UK", "CA", "FR", "DE", "ES", "IT"].map(country => (
                            <div key={country} className="flex items-center space-x-2">
                              <Checkbox id={`country-${country}`} checked={selectedCountries.includes(country)} onCheckedChange={() => toggleCountry(country)} className="border-green-500/50 data-[state=checked]:bg-green-500 data-[state=checked]:text-black" />
                              <Label htmlFor={`country-${country}`} className="text-xs font-mono cursor-pointer">{country}</Label>
                            </div>
                          ))}
                          {detectedCountries.filter(c => !["US", "BR", "AU", "UK", "CA", "FR", "DE", "ES", "IT"].includes(c)).map(country => (
                            <div key={country} className="flex items-center space-x-2">
                              <Checkbox id={`country-${country}`} checked={selectedCountries.includes(country)} onCheckedChange={() => toggleCountry(country)} className="border-green-500/50 data-[state=checked]:bg-green-500 data-[state=checked]:text-black" />
                              <Label htmlFor={`country-${country}`} className="text-xs font-mono cursor-pointer">{country}</Label>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="date-filter" className="text-xs font-mono text-green-500/70">ÚLTIMAS MENSAGENS:</Label>
                      <select id="date-filter" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-full bg-black border border-green-500/20 rounded-md p-2 font-mono text-sm text-green-500 focus:outline-none focus:ring-1 focus:ring-green-500">
                        <option value="none">Sem filtro</option>
                        <option value="90">Últimos 3 meses</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="mail-filter" className="text-xs font-mono text-green-500/70">MENSAGEM MAIOR OU IGUAL A:</Label>
                      <Input id="mail-filter" type="number" min="0" placeholder="Ex: 100" value={mailFilter} onChange={(e) => setMailFilter(e.target.value)} className="bg-black border-green-500/20 text-green-500 focus-visible:ring-green-500 font-mono" />
                    </div>

                    <div className="flex items-center space-x-2 bg-green-500/5 p-3 rounded-md border border-green-500/10">
                      <Checkbox id="only-mails" checked={onlyWithMails} onCheckedChange={(checked) => setOnlyWithMails(checked as boolean)} className="border-green-500 data-[state=checked]:bg-green-500 data-[state=checked]:text-black" />
                      <Label htmlFor="only-mails" className="text-xs font-mono text-green-500 cursor-pointer select-none">MOSTRAR APENAS COM CAMPO MAILS</Label>
                    </div>
                    
                    <Button onClick={applyFilter} className="w-full font-display tracking-wider border-green-500 text-green-500 hover:bg-green-500 hover:text-black" variant="outline">
                      APLICAR FILTRO
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column - Results */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card className="border-green-500/10 bg-black">
              <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                <span className="text-green-500/50 font-mono text-[9px] mb-1">TOTAL NEW</span>
                <span className="font-display text-lg">{totalNewLines.toLocaleString()}</span>
              </CardContent>
            </Card>
            <Card className="border-green-500/10 bg-black">
              <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                <span className="text-green-500/50 font-mono text-[9px] mb-1">TOTAL OLD</span>
                <span className="font-display text-lg">{totalOldLines.toLocaleString()}</span>
              </CardContent>
            </Card>
            <Card className="border-red-500/20 bg-red-500/5">
              <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                <span className="text-red-500/70 font-mono text-[9px] mb-1">NEW DUPES</span>
                <span className="font-display text-lg text-red-500">{newDuplicatesRemoved.toLocaleString()}</span>
              </CardContent>
            </Card>
            <Card className="border-red-500/20 bg-red-500/5">
              <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                <span className="text-red-500/70 font-mono text-[9px] mb-1">IN OLD DB</span>
                <span className="font-display text-lg text-red-500">{excludedByOld.toLocaleString()}</span>
              </CardContent>
            </Card>
            <Card className="border-green-500/40 bg-green-500/10 shadow-[0_0_10px_rgba(0,255,136,0.1)]">
              <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                <span className="text-green-500 font-mono text-[9px] mb-1">FINAL LINES</span>
                <span className="font-display text-lg">{filteredLines.length.toLocaleString()}</span>
              </CardContent>
            </Card>
          </div>

          <Card className="border-green-500/20 bg-black flex-1 flex flex-col min-h-[450px]">
            <CardContent className="p-6 flex-1 flex flex-col h-full">
              <div className="flex justify-between items-center mb-4">
                <h2 className="font-display text-xl text-green-500 flex items-center gap-2">
                  <Layout className="w-5 h-5" /> RESULT_STREAM
                </h2>
                {hasProcessed && filteredLines.length > 0 && (
                  <Button 
                    variant="outline" 
                    className="border-green-500 text-green-500 hover:bg-green-500 hover:text-black font-mono text-xs shadow-[0_0_10px_rgba(0,255,136,0.2)]"
                    onClick={downloadTxt}
                  >
                    <Download className="w-4 h-4 mr-2" /> BAIXAR TXT FILTRADO
                  </Button>
                )}
              </div>

              <div className="flex-1 bg-black rounded-md border border-green-500/20 relative overflow-hidden font-mono text-xs">
                {!hasProcessed ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-green-500/20">
                    <Database className="w-12 h-12 mb-4" />
                    <p className="tracking-widest animate-pulse">AWAITING INPUT_COMMANDS...</p>
                  </div>
                ) : (
                  <ScrollArea className="h-full absolute inset-0">
                    <div className="p-4">
                      {filteredLines.length === 0 ? (
                        <div className="text-center text-green-500/30 py-20">NO UNIQUE LINES FOUND AFTER FILTERS.</div>
                      ) : (
                        filteredLines.slice(0, 1000).map((line, i) => (
                          <div key={i} className="border-b border-green-500/5 py-1 text-green-500/70 truncate hover:text-green-500 transition-colors">
                            <span className="text-green-500/30 mr-2">{(i + 1).toString().padStart(4, '0')}</span>
                            {line}
                          </div>
                        ))
                      )}
                      {filteredLines.length > 1000 && (
                        <div className="mt-4 p-2 bg-green-500/5 border border-green-500/10 text-center text-[10px] text-green-500/60">
                          PREVIEW LIMITED TO FIRST 1000 LINES. DOWNLOAD FILE FOR FULL RESULT.
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
