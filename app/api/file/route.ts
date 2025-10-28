import fs from "fs";
import path from "path";
import { normalizeMarkdownFileName } from "@/utils/fileUtils";

const ROOT_DIR = path.join(process.cwd(), "docs", "wiki");

export async function GET(req: Request) {
  const filePath = req.headers.get('x-file-path');
  
  if (!filePath) {
    return new Response("Missing file path header", { status: 400 });
  }
  
  const targetPath = path.join(ROOT_DIR, filePath);
  
  if (!fs.existsSync(targetPath)) {
    return new Response("File not found", { status: 404 });
  }
  
  try {
    const content = fs.readFileSync(targetPath, "utf-8");
    return new Response(content);
  } catch (error) {
    console.error('File read error:', error);
    return new Response("Failed to read file", { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json();
  const { action, path: filePath, content, name, parent = "", oldPath, newPath } = body;
  const targetPath = filePath
    ? path.join(ROOT_DIR, filePath)
    : path.join(ROOT_DIR, parent, normalizeMarkdownFileName(name || ""));

  switch (action) {
    case "read":
      if (!fs.existsSync(targetPath)) return new Response("File not found", { status: 404 });
      return new Response(fs.readFileSync(targetPath, "utf-8"));

    case "write":
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, content, "utf-8");
      return new Response("File saved");

    case "create":
      if (fs.existsSync(targetPath)) {
        return new Response("File already exists", { status: 409 });
      }
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, content || `# ${name}\n\n내용을 작성하세요.`, "utf-8");
      return new Response("File created");

    case "createFolder":
      const folderPath = filePath ? path.join(ROOT_DIR, filePath) : path.join(ROOT_DIR, parent, name);
      console.log('createFolder 요청:', { filePath, parent, name, folderPath });
      
      if (fs.existsSync(folderPath)) {
        return new Response("Folder already exists", { status: 409 });
      }
      
      fs.mkdirSync(folderPath, { recursive: true });
      return new Response("Folder created");

    case "mkdir":
      const mkdirPath = path.join(ROOT_DIR, filePath);
      console.log('mkdir 요청:', { filePath, mkdirPath });
      
      if (fs.existsSync(mkdirPath)) {
        return new Response("Folder already exists", { status: 409 });
      }
      
      fs.mkdirSync(mkdirPath, { recursive: true });
      return new Response("Folder created");

    case "rename":
      const oldFullPath = path.join(ROOT_DIR, oldPath);
      const newFullPath = path.join(ROOT_DIR, newPath);
      
      console.log('📝 Rename 요청:', { oldPath, newPath, oldFullPath, newFullPath });
      
      if (!fs.existsSync(oldFullPath)) {
        console.log('❌ 원본 파일/폴더가 존재하지 않음:', oldFullPath);
        return new Response("File not found", { status: 404 });
      }
      
      if (fs.existsSync(newFullPath)) {
        console.log('❌ 대상 파일/폴더가 이미 존재함:', newFullPath);
        return new Response("Target already exists", { status: 409 });
      }
      
      try {
        // 대상 디렉토리가 존재하지 않으면 생성
        fs.mkdirSync(path.dirname(newFullPath), { recursive: true });
        
        // 파일 내용을 보존하는 안전한 rename 연산
        fs.renameSync(oldFullPath, newFullPath);
        
        console.log('✅ Rename 성공:', { from: oldFullPath, to: newFullPath });
        return new Response("File/Folder renamed successfully");
      } catch (error) {
        console.error('❌ Rename 실패:', error);
        return new Response(`Rename failed: ${error instanceof Error ? error.message : 'Unknown error'}`, { status: 500 });
      }

    case "delete":
      if (fs.existsSync(targetPath)) {
        const stats = fs.statSync(targetPath);
        if (stats.isDirectory()) {
          fs.rmSync(targetPath, { recursive: true, force: true });
        } else {
          fs.unlinkSync(targetPath);
        }
      }
      return new Response("File/Folder deleted");

    default:
      return new Response("Invalid action", { status: 400 });
  }
}
