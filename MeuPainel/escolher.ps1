# Janela do Explorador para escolher uma pasta (atalhos, Acesso rapido, barra de endereco e miniaturas). Escreve o caminho; vazio = cancelou.
# -Varios: escolhe arquivos (um ou muitos); escreve um caminho por linha. -Inicial vale so na primeira vez (depois lembra a ultima pasta).
# -Ver: mostra tambem os videos e fotos de dentro; vale a pasta que estiver aberta. Sem acentos aqui: o PowerShell 5 le este arquivo em ANSI.
param([string]$Titulo = "Escolha a pasta", [string]$Inicial = "", [string]$Botao = "Usar esta pasta", [string]$Lugares = "", [switch]$Ver, [switch]$Varios)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System; using System.IO; using System.Runtime.InteropServices;
public static class Escolhe {
  [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] class Dlg {}
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct Filtro { [MarshalAs(UnmanagedType.LPWStr)] public string nome; [MarshalAs(UnmanagedType.LPWStr)] public string ext; }
  [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IItem { void BindToHandler(IntPtr a, ref Guid b, ref Guid c, out IntPtr d); void GetParent(out IItem p); void GetDisplayName(uint t, [MarshalAs(UnmanagedType.LPWStr)] out string n); void GetAttributes(uint m, out uint a); void Compare(IItem i, uint h, out int o); }
  [ComImport, Guid("D57C7288-D4AD-4768-BE02-9D969532D960"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDlg {
    [PreserveSig] int Show(IntPtr dono);
    void SetFileTypes(uint n, [MarshalAs(UnmanagedType.LPArray)] Filtro[] f); void SetFileTypeIndex(uint i); void GetFileTypeIndex(out uint i);
    void Advise(IntPtr e, out uint c); void Unadvise(uint c); void SetOptions(uint o); void GetOptions(out uint o);
    void SetDefaultFolder(IItem i); void SetFolder(IItem i); void GetFolder(out IItem i); void GetCurrentSelection(out IItem i);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string n); void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string n);
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string t); void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string t); void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string t);
    void GetResult(out IItem i); void AddPlace(IItem i, int onde); void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string e); void Close(int hr); void SetClientGuid(ref Guid g);
    void ClearClientData(); void SetFilter(IntPtr f); void GetResults(out ILista l); void GetSelectedItems(out ILista l);
  }
  [ComImport, Guid("B63EA76D-1F85-456F-A19C-48159EFA858B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ILista { void BindToHandler(IntPtr a, ref Guid b, ref Guid c, out IntPtr d); void GetPropertyStore(int f, ref Guid g, out IntPtr v); void GetPropertyDescriptionList(IntPtr k, ref Guid g, out IntPtr v); void GetAttributes(int f, uint m, out uint a); void GetCount(out uint n); void GetItemAt(uint i, out IItem x); }
  [DllImport("shell32.dll", CharSet=CharSet.Unicode, PreserveSig=false)] static extern void SHCreateItemFromParsingName(string p, IntPtr c, ref Guid g, out IItem i);
  static IItem Item(string p) { Guid g = typeof(IItem).GUID; IItem i; SHCreateItemFromParsingName(p, IntPtr.Zero, ref g, out i); return i; }
  public static string Abre(IntPtr dono, string titulo, string inicial, string botao, string[] lugares, bool ver, bool varios) {
    IDlg d = (IDlg)new Dlg(); uint o; d.GetOptions(out o);
    Guid g = varios ? new Guid("6b1d5c52-3a0e-4f0e-9c55-2f5a7e10b013") : ver ? new Guid("6b1d5c52-3a0e-4f0e-9c55-2f5a7e10b001") : new Guid("6b1d5c52-3a0e-4f0e-9c55-2f5a7e10b002"); d.SetClientGuid(ref g);
    if (ver || varios) {
      // so disco, nao muda a pasta atual; varios = muitos arquivos que existem; ver = aceita nome que nao existe
      d.SetOptions(varios ? o | 0x40u | 0x200u | 0x8u | 0x1000u : (o | 0x40u | 0x100u | 0x8u) & ~0x1000u);
      d.SetFileTypes(2, new Filtro[] { new Filtro { nome = "V\u00eddeos e fotos", ext = "*.mp4;*.mov;*.mkv;*.webm;*.avi;*.m4v;*.mxf;*.jpg;*.jpeg;*.jfif;*.png;*.webp" }, new Filtro { nome = "Tudo", ext = "*.*" } });
      if (!varios) { d.SetFileNameLabel("Entre na pasta e clique em:"); d.SetFileName(botao); }
    } else d.SetOptions(o | 0x20u | 0x40u | 0x8u);
    d.SetTitle(titulo); d.SetOkButtonLabel(botao);
    foreach (string l in lugares) if (Directory.Exists(l)) try { d.AddPlace(Item(l), 1); } catch {}
    if (Directory.Exists(inicial)) try { IItem ii = Item(Path.GetFullPath(inicial)); if (varios) d.SetDefaultFolder(ii); else d.SetFolder(ii); } catch {}
    int hr = d.Show(dono); if (hr == unchecked((int)0x800704C7)) return ""; Marshal.ThrowExceptionForHR(hr);
    IItem r; string p;
    if (varios) { ILista l; uint n; d.GetResults(out l); l.GetCount(out n); string[] v = new string[n]; for (uint i = 0; i < n; i++) { l.GetItemAt(i, out r); r.GetDisplayName(0x80058000, out v[i]); } return String.Join("\n", v); }
    d.GetResult(out r); r.GetDisplayName(0x80058000, out p);
    return ver && !Directory.Exists(p) ? Path.GetDirectoryName(p) : p;
  }
}
'@
# dono invisivel e sempre por cima: a janela nao fica escondida atras do Premiere
$f = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; FormBorderStyle = "None"; Opacity = 0; StartPosition = "CenterScreen"; Width = 1; Height = 1 }
$f.Show(); $f.Activate()
try { [Console]::Out.Write([Escolhe]::Abre($f.Handle, $Titulo, $Inicial, $Botao, @($Lugares.Split("|") | Where-Object { $_ }), [bool]$Ver, [bool]$Varios)) } finally { $f.Close() }
