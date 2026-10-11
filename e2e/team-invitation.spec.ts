import {test,expect} from "@playwright/test";
test("a team link retains its secret locally through sign-in and removes it from the address bar",async({page})=>{
 const token="b".repeat(64); const navigation:string[]=[]; const errors:string[]=[];
 page.on("request",r=>{if(r.isNavigationRequest()) navigation.push(r.url());});page.on("pageerror",e=>errors.push(e.message));
 await page.goto(`/team-invitation#${token}`);
 const reject=page.getByRole("button",{name:"Reject Non-Essential",exact:true});if(await reject.isVisible()) await reject.click();
 await expect(page.getByRole("link",{name:"Sign in with the invited email"})).toHaveAttribute("href","/auth/sign-in?next=%2Fteam-invitation");
 await expect.poll(()=>page.url()).not.toContain("#");expect(navigation.every(u=>!u.includes(token))).toBe(true);
 await page.reload();await expect(page.getByRole("link",{name:"Sign in with the invited email"})).toBeVisible();
 expect((await page.evaluate(()=>JSON.parse(sessionStorage.getItem("stimapulse-team-invitation")||"null")))?.token).toBe(token);
 const size=await page.evaluate(()=>({width:document.documentElement.clientWidth,content:document.documentElement.scrollWidth}));expect(size.content).toBeLessThanOrEqual(size.width+1);expect(errors).toEqual([]);
});
test("expired local invitation state cannot submit an acceptance",async({page})=>{
 await page.goto("/team-invitation");await page.evaluate(()=>sessionStorage.setItem("stimapulse-team-invitation",JSON.stringify({token:"c".repeat(64),expires:Date.now()-1})));await page.reload();
 await expect(page.getByText("Open the complete invitation link from your email.")).toBeVisible();await expect(page.getByRole("button",{name:"Accept invitation"})).toHaveCount(0);
});
