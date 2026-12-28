param(
  [Parameter(Mandatory=$true)][string]$Source,
  [string]$OutDir = (Join-Path $PSScriptRoot '..\godot\assets\tiles'),
  [int]$Threshold = 34,
  [int]$Feather = 16
)

Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class TileSlicer {
    public static void SliceAll(string sourcePath, string outDir, int threshold, int feather) {
        if (!File.Exists(sourcePath)) throw new FileNotFoundException("Source sprite sheet not found", sourcePath);
        Directory.CreateDirectory(outDir);

        using (var srcBmp = new Bitmap(sourcePath)) {
            int W = srcBmp.Width;
            int H = srcBmp.Height;
            int colW = W / 3;
            int rowH = H / 2;
            Console.WriteLine("Loaded sprite sheet: " + W + "x" + H + ", cell=" + colW + "x" + rowH);

            var items = new[] {
                new { Name = "hq",         Col = 0, Row = 0 },
                new { Name = "warehouse",  Col = 1, Row = 0 },
                new { Name = "site",       Col = 2, Row = 0 },
                new { Name = "showroom",   Col = 0, Row = 1 },
                new { Name = "empty_plot", Col = 1, Row = 1 },
                new { Name = "apartment",  Col = 2, Row = 1 }
            };

            foreach (var it in items) {
                int rx = it.Col * colW;
                int ry = it.Row * rowH;
                int cw = (it.Col == 2) ? (W - rx) : colW;
                int ch = (it.Row == 1) ? (H - ry) : rowH;

                using (var cell = new Bitmap(cw, ch, PixelFormat.Format32bppArgb)) {
                    using (var g = Graphics.FromImage(cell)) {
                        g.DrawImage(srcBmp, new Rectangle(0, 0, cw, ch), rx, ry, cw, ch, GraphicsUnit.Pixel);
                    }

                    var rect = new Rectangle(0, 0, cw, ch);
                    var data = cell.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                    int stride = data.Stride;
                    byte[] buf = new byte[stride * ch];
                    Marshal.Copy(data.Scan0, buf, 0, buf.Length);

                    int[] sampleX = { 4, cw - 5, 4, cw - 5 };
                    int[] sampleY = { 4, 4, ch - 5, ch - 5 };
                    int bgR = 0, bgG = 0, bgB = 0;
                    for (int s = 0; s < 4; s++) {
                        int off = sampleY[s] * stride + sampleX[s] * 4;
                        bgB += buf[off];
                        bgG += buf[off + 1];
                        bgR += buf[off + 2];
                    }
                    bgR /= 4; bgG /= 4; bgB /= 4;

                    int total = cw * ch;
                    bool[] visited = new bool[total];
                    bool[] bgMask = new bool[total];
                    int[] queue = new int[total];
                    int qHead = 0, qTail = 0;
                    double maxDist = threshold + feather;

                    Action<int, int> tryEnqueue = (px, py) => {
                        if (px < 0 || py < 0 || px >= cw || py >= ch) return;
                        int idx = py * cw + px;
                        if (visited[idx]) return;
                        visited[idx] = true;
                        int off = py * stride + px * 4;
                        int db = buf[off] - bgB;
                        int dg = buf[off + 1] - bgG;
                        int dr = buf[off + 2] - bgR;
                        double dist = Math.Sqrt(dr * dr + dg * dg + db * db);
                        if (dist <= maxDist) {
                            bgMask[idx] = true;
                            queue[qTail++] = idx;
                        }
                    };

                    for (int x = 0; x < cw; x++) { tryEnqueue(x, 0); tryEnqueue(x, ch - 1); }
                    for (int y = 0; y < ch; y++) { tryEnqueue(0, y); tryEnqueue(cw - 1, y); }

                    while (qHead < qTail) {
                        int idx = queue[qHead++];
                        int px = idx % cw;
                        int py = idx / cw;
                        if (px > 0) tryEnqueue(px - 1, py);
                        if (px < cw - 1) tryEnqueue(px + 1, py);
                        if (py > 0) tryEnqueue(px, py - 1);
                        if (py < ch - 1) tryEnqueue(px, py + 1);
                    }

                    int minX = cw, minY = ch, maxX = 0, maxY = 0;
                    for (int y = 0; y < ch; y++) {
                        int rowOff = y * stride;
                        for (int x = 0; x < cw; x++) {
                            int idx = y * cw + x;
                            int off = rowOff + x * 4;
                            if (bgMask[idx]) {
                                int db = buf[off] - bgB;
                                int dg = buf[off + 1] - bgG;
                                int dr = buf[off + 2] - bgR;
                                double dist = Math.Sqrt(dr * dr + dg * dg + db * db);
                                if (dist <= threshold) {
                                    buf[off] = 0; buf[off + 1] = 0; buf[off + 2] = 0; buf[off + 3] = 0;
                                } else {
                                    double frac = Math.Min(1.0, (dist - threshold) / (double)feather);
                                    buf[off + 3] = (byte)(frac * 255.0);
                                }
                            } else {
                                if (x < minX) minX = x;
                                if (x > maxX) maxX = x;
                                if (y < minY) minY = y;
                                if (y > maxY) maxY = y;
                            }
                        }
                    }

                    Marshal.Copy(buf, 0, data.Scan0, buf.Length);
                    cell.UnlockBits(data);

                    if (maxX < minX || maxY < minY) { minX = 0; minY = 0; maxX = cw - 1; maxY = ch - 1; }
                    int bw = Math.Max(1, maxX - minX + 1);
                    int bh = Math.Max(1, maxY - minY + 1);
                    double scale = Math.Min(240.0 / bw, 240.0 / bh);
                    int dw = Math.Max(1, (int)(bw * scale));
                    int dh = Math.Max(1, (int)(bh * scale));
                    int dx = (256 - dw) / 2;
                    int dy = 250 - dh;

                    using (var outBmp = new Bitmap(256, 256, PixelFormat.Format32bppArgb)) {
                        using (var og = Graphics.FromImage(outBmp)) {
                            og.InterpolationMode = InterpolationMode.HighQualityBicubic;
                            og.SmoothingMode = SmoothingMode.HighQuality;
                            og.Clear(Color.Transparent);
                            og.DrawImage(cell, new Rectangle(dx, dy, dw, dh), minX, minY, bw, bh, GraphicsUnit.Pixel);
                        }
                        string outPath = Path.Combine(outDir, it.Name + ".png");
                        outBmp.Save(outPath, ImageFormat.Png);
                        Console.WriteLine("Saved " + it.Name + ".png (bounds " + bw + "x" + bh + " -> " + dw + "x" + dh + ", bg=" + bgR + "," + bgG + "," + bgB + ")");
                    }
                }
            }
        }
    }
}
'@

Add-Type -TypeDefinition $code -ReferencedAssemblies 'System.Drawing'
[TileSlicer]::SliceAll($Source, $OutDir, $Threshold, $Feather)
