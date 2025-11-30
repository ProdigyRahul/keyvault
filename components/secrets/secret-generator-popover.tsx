"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Dices,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
  ShieldCheck,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  generateRandomValue,
  generateSymmetricKey,
  getStrengthLabel,
  VALUE_TYPE_OPTIONS,
  FORMAT_OPTIONS,
  KEY_SIZE_OPTIONS,
  LENGTH_PRESETS,
  DEFAULT_LENGTH,
  DEFAULT_FORMAT,
  DEFAULT_KEY_SIZE,
  type ValueType,
  type OutputFormat,
  type SymmetricKeySize,
} from "@/lib/crypto/generators";

interface SecretGeneratorPopoverProps {
  onGenerate: (value: string) => void;
  disabled?: boolean;
}

export function SecretGeneratorPopover({
  onGenerate,
  disabled,
}: SecretGeneratorPopoverProps) {
  const [open, setOpen] = useState(false);

  // Generator state
  const [valueType, setValueType] = useState<ValueType>("random");
  const [format, setFormat] = useState<OutputFormat>(DEFAULT_FORMAT);
  const [length, setLength] = useState(DEFAULT_LENGTH);
  const [customLength, setCustomLength] = useState("");
  const [keySize, setKeySize] = useState<SymmetricKeySize>(DEFAULT_KEY_SIZE);

  // Generated value state
  const [generatedValue, setGeneratedValue] = useState("");
  const [entropyBits, setEntropyBits] = useState(0);
  const [isValueVisible, setIsValueVisible] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Regenerate function
  const regenerate = useCallback(() => {
    setIsGenerating(true);
    try {
      let result;
      switch (valueType) {
        case "random":
          result = generateRandomValue(length, format);
          break;
        case "symmetric-key":
          result = generateSymmetricKey(keySize, format);
          break;
      }
      setGeneratedValue(result.value);
      setEntropyBits(result.entropyBits);
    } catch (error) {
      console.error("Generation error:", error);
      toast.error("Failed to generate value");
    } finally {
      setIsGenerating(false);
    }
  }, [valueType, format, length, keySize]);

  // Auto-regenerate when popover opens or config changes
  useEffect(() => {
    if (open) {
      regenerate();
    }
  }, [open, valueType, format, length, keySize, regenerate]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Enter: Use the generated value
      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        // Don't trigger if focus is on an input that might need Enter
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" && target.getAttribute("type") === "number") {
          return;
        }
        e.preventDefault();
        if (generatedValue && !isGenerating) {
          onGenerate(generatedValue);
          setOpen(false);
        }
      }

      // R: Regenerate
      if (e.key === "r" && !e.metaKey && !e.ctrlKey) {
        const target = e.target as HTMLElement;
        if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
          e.preventDefault();
          regenerate();
        }
      }

      // Escape: Close popover
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, generatedValue, isGenerating, regenerate, onGenerate]);

  // Reset state when closing
  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen);
    if (!newOpen) {
      // Reset to defaults
      setValueType("random");
      setFormat(DEFAULT_FORMAT);
      setLength(DEFAULT_LENGTH);
      setCustomLength("");
      setKeySize(DEFAULT_KEY_SIZE);
      setIsValueVisible(false);
    }
  };

  // Handle custom length input
  const handleCustomLength = (value: string) => {
    setCustomLength(value);
    const num = parseInt(value, 10);
    if (!isNaN(num) && num >= 1 && num <= 256) {
      setLength(num);
    }
  };

  // Handle length preset click
  const handlePresetClick = (preset: number) => {
    setLength(preset);
    setCustomLength("");
  };

  // Handle use value
  const handleUseValue = () => {
    onGenerate(generatedValue);
    setOpen(false);
  };

  // Copy to clipboard
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Failed to copy");
    }
  };

  // Mask value for display
  const maskValue = (value: string) => {
    if (value.length <= 8) return "•".repeat(value.length);
    return value.slice(0, 4) + "•".repeat(Math.min(value.length - 8, 24)) + value.slice(-4);
  };

  const strength = getStrengthLabel(entropyBits);
  const isCustomLengthActive =
    customLength !== "" && !LENGTH_PRESETS.includes(length as typeof LENGTH_PRESETS[number]);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          className="h-7 w-7 shrink-0"
          aria-label="Generate random value"
          title="Generate random value"
        >
          <Dices className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end" sideOffset={8}>
        <div className="space-y-4">
          {/* Header */}
          <div className="space-y-1">
            <h4 className="font-medium text-sm">Generate Secret Value</h4>
            <p className="text-xs text-muted-foreground">
              Cryptographically secure random generation
            </p>
          </div>

          {/* Value Type Tabs */}
          <Tabs
            value={valueType}
            onValueChange={(v) => setValueType(v as ValueType)}
          >
            <TabsList className="w-full">
              {VALUE_TYPE_OPTIONS.map((opt) => (
                <TabsTrigger key={opt.value} value={opt.value} className="flex-1 text-xs">
                  {opt.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* Random Value Config */}
            <TabsContent value="random" className="space-y-3 mt-3">
              {/* Format Selection */}
              <div className="space-y-2">
                <Label className="text-xs">Format</Label>
                <div className="flex gap-1">
                  {FORMAT_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={format === opt.value ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFormat(opt.value)}
                      className="flex-1 text-xs h-8"
                      title={opt.description}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Length Selection */}
              <div className="space-y-2">
                <Label className="text-xs">Length</Label>
                <div className="flex gap-1 flex-wrap">
                  {LENGTH_PRESETS.map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={
                        length === preset && !isCustomLengthActive
                          ? "default"
                          : "outline"
                      }
                      size="sm"
                      onClick={() => handlePresetClick(preset)}
                      className="h-8 px-3 text-xs"
                    >
                      {preset}
                    </Button>
                  ))}
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="Custom"
                    value={customLength}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      handleCustomLength(val);
                    }}
                    className={cn(
                      "w-20 h-8 text-xs [appearance:textfield]",
                      isCustomLengthActive && "ring-2 ring-primary"
                    )}
                  />
                </div>
              </div>
            </TabsContent>

            {/* Symmetric Key Config */}
            <TabsContent value="symmetric-key" className="space-y-3 mt-3">
              {/* Key Size Selection */}
              <div className="space-y-2">
                <Label className="text-xs">Key Size</Label>
                <div className="flex gap-1">
                  {KEY_SIZE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      variant={keySize === opt.value ? "default" : "outline"}
                      size="sm"
                      onClick={() => setKeySize(opt.value)}
                      className="flex-1 text-xs h-8"
                      title={opt.description}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Format Selection */}
              <div className="space-y-2">
                <Label className="text-xs">Format</Label>
                <div className="flex gap-1">
                  {FORMAT_OPTIONS.filter((opt) => opt.value !== "base62").map(
                    (opt) => (
                      <Button
                        key={opt.value}
                        type="button"
                        variant={format === opt.value ? "default" : "outline"}
                        size="sm"
                        onClick={() => setFormat(opt.value)}
                        className="flex-1 text-xs h-8"
                        title={opt.description}
                      >
                        {opt.label}
                      </Button>
                    )
                  )}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {/* Entropy Display */}
          <div className="flex items-center gap-2 p-2 rounded-md bg-muted/50">
            <ShieldCheck
              className={cn("h-4 w-4", strength.color)}
            />
            <span className="text-xs">
              <strong>{entropyBits}</strong> bits of entropy
            </span>
            <Badge
              variant="outline"
              className={cn("text-xs ml-auto", strength.color)}
            >
              {strength.label}
            </Badge>
          </div>

          {/* Preview Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Preview</Label>
              <div className="flex gap-1 items-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => setIsValueVisible(!isValueVisible)}
                  title={isValueVisible ? "Hide" : "Show"}
                >
                  {isValueVisible ? (
                    <EyeOff className="h-3 w-3" />
                  ) : (
                    <Eye className="h-3 w-3" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={regenerate}
                  disabled={isGenerating}
                  title="Regenerate (R)"
                >
                  <RefreshCw
                    className={cn("h-3 w-3", isGenerating && "animate-spin")}
                  />
                </Button>
                <Kbd className="ml-1">R</Kbd>
              </div>
            </div>

            {/* Value Preview */}
            <div className="relative">
              <Input
                readOnly
                value={isValueVisible ? generatedValue : maskValue(generatedValue)}
                className="font-mono text-xs pr-8"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
                onClick={() => copyToClipboard(generatedValue)}
                title="Copy"
              >
                <Copy className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t">
            <p className="text-[10px] text-muted-foreground">
              <Kbd>Esc</Kbd> close · <Kbd>R</Kbd> regenerate
            </p>
            <div className="flex gap-2 items-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleUseValue}
                disabled={!generatedValue || isGenerating}
                className="gap-1"
              >
                Use Value
                <Kbd className="bg-primary-foreground/20 text-primary-foreground">⏎</Kbd>
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
