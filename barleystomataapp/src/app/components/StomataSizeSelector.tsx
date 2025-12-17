'use client';

import React from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";

interface StomataSizeSelectorProps {
  value: number;
  onChange: (value: number) => void;
}

export function StomataSizeSelector({ value, onChange }: StomataSizeSelectorProps) {
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = parseInt(event.target.value);
    if (!isNaN(newValue) && newValue >= 5 && newValue <= 100) {
      onChange(newValue);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Stomata Size</CardTitle>
        <CardDescription>
          Adjust the expected size of stomata in pixels
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4">
          <div className="flex items-center gap-4">
            <label htmlFor="stomata-size" className="text-sm font-medium">Size (px):</label>
            <Input
              id="stomata-size"
              type="number"
              value={value}
              onChange={handleInputChange}
              min={5}
              max={100}
              className="w-20"
            />
          </div>
          <Slider
            value={value}
            onChange={(e) => onChange(parseInt(e.target.value))}
            min={5}
            max={100}
            step={1}
            className="w-full"
          />
        </div>
      </CardContent>
    </Card>
  );
} 