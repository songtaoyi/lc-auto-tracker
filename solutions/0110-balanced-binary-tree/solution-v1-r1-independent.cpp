/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 *     TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left),
 * right(right) {}
 * };
 */
class Solution {
public:
    bool isBalanced(TreeNode* root) {
        if (root == nullptr)
            return true;
        return depth(root) != -1;
    }

private:
    int depth(TreeNode* node) {
        if (node->left == nullptr && node->right == nullptr)
            return 1;
        int left, right;
        if (node->left == nullptr)
            left = 0;
        else {
            left = depth(node->left);
            if (left == -1)
                return -1;
        }
        if (node->right == nullptr)
            right = 0;
        else {
            right = depth(node->right);
            if (right == -1)
                return -1;
        }

        if (abs(left - right) > 1)
            return -1;
        else
            return max(left, right) + 1;
    }
};