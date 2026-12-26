Add-Type -ReferencedAssemblies System.Drawing @'
using System;using System.Text;using System.Runtime.InteropServices;using System.Collections.Generic;
public class W{delegate bool CB(IntPtr h,IntPtr l);
[DllImport("user32.dll")]static extern bool EnumWindows(CB c,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr h,CB c,IntPtr l);
[DllImport("user32.dll")]static extern int GetDlgCtrlID(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,string s);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,StringBuilder s);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,int m,IntPtr w,IntPtr l);
public static string Cls(IntPtr h){var s=new StringBuilder(99);GetClassName(h,s,99);return s.ToString();}
public static string Txt(IntPtr h){var s=new StringBuilder(300);GetWindowText(h,s,300);return s.ToString();}
public static List<IntPtr> Dialogs(int pid){var r=new List<IntPtr>();EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h)&&Cls(h)=="#32770")r.Add(h);return true;},IntPtr.Zero);return r;}
[StructLayout(LayoutKind.Sequential)]public struct R{public int l,t,r,b;}
[DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out R r);
[DllImport("user32.dll")]static extern bool PrintWindow(IntPtr h,IntPtr dc,uint f);
public static string Shot(IntPtr h,string f){R r;GetWindowRect(h,out r);var b=new System.Drawing.Bitmap(r.r-r.l,r.b-r.t);var g=System.Drawing.Graphics.FromImage(b);var dc=g.GetHdc();bool ok=PrintWindow(h,dc,2);g.ReleaseHdc(dc);b.Save(f);return ok+" "+b.Width+"x"+b.Height;}
public static List<IntPtr> All(int pid){var r=new List<IntPtr>();EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==pid&&IsWindowVisible(h))r.Add(h);return true;},IntPtr.Zero);return r;}
public static IntPtr Child(IntPtr d,string c,int id){IntPtr f=IntPtr.Zero;EnumChildWindows(d,(h,l)=>{if(Cls(h)==c&&(GetDlgCtrlID(h)==id)){f=h;return false;}return true;},IntPtr.Zero);return f;}}
'@
