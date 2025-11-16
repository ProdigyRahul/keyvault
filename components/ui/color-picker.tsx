"use client";

import * as React from "react";
import { HexColorPicker } from "react-colorful";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  presetColors?: string[];
  className?: string;
}

export function ColorPicker({
  value,
  onChange,
  presetColors = [
    "#3b82f6", // blue
    "#eab308", // yellow
    "#ef4444", // red
    "#22c55e", // green
    "#a855f7", // purple
    "#ec4899", // pink
    "#14b8a6", // teal
    "#f97316", // orange
  ],
  className,
}: ColorPickerProps) {
  const [localValue, setLocalValue] = React.useState(value);
  const [inputValue, setInputValue] = React.useState(value);

  // Sync local value when prop changes
  React.useEffect(() => {
    setLocalValue(value);
    setInputValue(value);
  }, [value]);

  const handleColorChange = (newColor: string) => {
    setLocalValue(newColor);
    setInputValue(newColor);
    onChange(newColor);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setInputValue(newValue);

    // Validate hex color format
    if (/^#[0-9A-Fa-f]{6}$/.test(newValue)) {
      setLocalValue(newValue);
      onChange(newValue);
    }
  };

  const handleInputBlur = () => {
    // If input is invalid, reset to current color
    if (!/^#[0-9A-Fa-f]{6}$/.test(inputValue)) {
      setInputValue(localValue);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "w-[120px] justify-start text-left font-normal",
            className
          )}
        >
          <div
            className="h-5 w-5 rounded-sm border border-border mr-2 shrink-0"
            style={{ backgroundColor: localValue }}
          />
          <span className="text-xs font-mono">{localValue}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start">
        <div className="space-y-3">
          {/* Color Picker */}
          <div className="rounded-lg overflow-hidden">
            <HexColorPicker
              color={localValue}
              onChange={handleColorChange}
              style={{ width: "100%" }}
            />
          </div>

          {/* Hex Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Hex Color
            </label>
            <Input
              value={inputValue}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              placeholder="#000000"
              className="h-9 font-mono text-xs"
              maxLength={7}
            />
          </div>

          {/* Preset Colors */}
          {presetColors.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Preset Colors
              </label>
              <div className="grid grid-cols-8 gap-2">
                {presetColors.map((presetColor) => (
                  <button
                    key={presetColor}
                    type="button"
                    className={cn(
                      "h-7 w-7 rounded-md border-2 transition-all hover:scale-110",
                      localValue.toLowerCase() === presetColor.toLowerCase()
                        ? "border-foreground ring-2 ring-ring ring-offset-2 ring-offset-background"
                        : "border-transparent hover:border-muted-foreground/50"
                    )}
                    style={{ backgroundColor: presetColor }}
                    onClick={() => handleColorChange(presetColor)}
                    aria-label={`Select color ${presetColor}`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
