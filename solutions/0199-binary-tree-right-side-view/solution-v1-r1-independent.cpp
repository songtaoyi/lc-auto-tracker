/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 *     TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
 * };
 */
class Solution {
public:
    vector<int> rightSideView(TreeNode* root) {
        if(root == nullptr)
            return {};
        vector<int> ans;
        dfs(1, root, ans);
        return ans;
    }
private:
    void dfs(int level, TreeNode* node, vector<int>& ans){
        if(ans.size()<level){
            ans.push_back(node->val);
        }
        if(node->right != nullptr)
            dfs(level+1, node->right, ans);
        if(node->left !=nullptr)
            dfs(level+1, node->left, ans);
    }

};